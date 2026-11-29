import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

type UserRole = 'admin' | 'gerente' | 'operador';

interface StoredUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  passwordHash: string;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  isEnvAdmin?: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const USERS_FILE = path.resolve(DATA_DIR, 'users.json');
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS_PER_WINDOW = 20;

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function readUsers(): StoredUser[] {
  ensureDataDir();
  if (!fs.existsSync(USERS_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[]): void {
  ensureDataDir();
  const resolved = path.resolve(USERS_FILE);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Ruta de almacenamiento inválida');
  }
  const tmpFile = `${resolved}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(users, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  fs.renameSync(tmpFile, resolved);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function verifySecretConstantTime(input: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function toPublicUser(u: StoredUser): PublicUser {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

function signSessionToken(user: PublicUser): string {
  const payload = {
    sub: user.id,
    username: user.username,
    role: user.role,
    isEnvAdmin: Boolean(user.isEnvAdmin),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifySessionToken(
  token: string
): {
  sub: string;
  username: string;
  role: UserRole;
  isEnvAdmin: boolean;
  exp: number;
} | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    );
    if (!parsed?.sub || !parsed?.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isValidUsername(username: string): boolean {
  return /^[a-zA-Z0-9._-]{3,32}$/.test(username);
}

function isValidRole(role: unknown): role is UserRole {
  return role === 'admin' || role === 'gerente' || role === 'operador';
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function checkRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    next();
    return;
  }
  if (entry.count >= MAX_ATTEMPTS_PER_WINDOW) {
    res.status(429).json({
      error:
        'Demasiados intentos de acceso. Espera unos minutos antes de intentar de nuevo.',
    });
    return;
  }
  entry.count += 1;
  next();
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesión no autenticada.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesión inválida o expirada.' });
    return;
  }

  if (payload.isEnvAdmin && getEnvAdminPassword().length > 0) {
    req.authUser = {
      id: payload.sub,
      username: payload.username,
      displayName: 'Administrador Principal',
      role: 'admin',
      active: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
      isEnvAdmin: true,
    };
    next();
    return;
  }

  const users = readUsers();
  const user = users.find((u) => u.id === payload.sub);
  if (!user || !user.active) {
    res.status(401).json({ error: 'Tu cuenta se encuentra inactiva o fue eliminada.' });
    return;
  }

  req.authUser = toPublicUser(user);
  next();
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({
      error: 'Solo un administrador puede gestionar usuarios y accesos.',
    });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  function getGoogleClientId(): string {
    const fromEnv = (
      process.env.GOOGLE_CLIENT_ID ||
      process.env.VITE_GOOGLE_CLIENT_ID ||
      ''
    ).trim();
    if (fromEnv) return fromEnv;
    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        if (typeof parsed?.oAuthClientId === 'string') {
          return parsed.oAuthClientId.trim();
        }
      }
    } catch {
      // Ignore missing or unreadable config
    }
    return '';
  }

  // Estado inicial de autenticación
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const users = readUsers();
    const hasAdminInStore = users.some((u) => u.role === 'admin' && u.active);
    const envAdminConfigured = getEnvAdminPassword().length > 0;
    res.json({
      initialized: hasAdminInStore || envAdminConfigured,
      envAdminConfigured,
      hasStoredUsers: users.length > 0,
      googleClientId: getGoogleClientId(),
    });
  });

  // Registro único inicial del administrador (cuando no hay admin ni ADMIN_PASSWORD)
  app.post('/api/auth/setup', checkRateLimit, (req: Request, res: Response) => {
    const envPass = getEnvAdminPassword();
    const users = readUsers();
    const hasAdmin = users.some((u) => u.role === 'admin');

    if (envPass.length > 0 || hasAdmin) {
      res.status(409).json({
        error:
          'La cuenta administradora inicial ya se encuentra configurada. Inicia sesión con tus credenciales.',
      });
      return;
    }

    const rawUsername = String(req.body?.username || '').trim().toLowerCase();
    const displayName = String(req.body?.displayName || '').trim();
    const password = String(req.body?.password || '');

    if (!isValidUsername(rawUsername)) {
      res.status(400).json({
        error:
          'El usuario debe tener entre 3 y 32 caracteres (letras, números, punto, guion o guion bajo).',
      });
      return;
    }
    if (displayName.length < 2 || displayName.length > 60) {
      res.status(400).json({
        error: 'El nombre completo debe tener entre 2 y 60 caracteres.',
      });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        error: 'La contraseña debe tener al menos 6 caracteres.',
      });
      return;
    }

    const now = new Date().toISOString();
    const newAdmin: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      username: rawUsername,
      displayName,
      role: 'admin',
      passwordHash: hashPassword(password),
      active: true,
      createdAt: now,
      lastLoginAt: now,
    };

    writeUsers([newAdmin]);
    const publicUser = toPublicUser(newAdmin);
    const token = signSessionToken(publicUser);
    res.status(201).json({ token, user: publicUser });
  });

  // Inicio de sesión con usuario y contraseña
  app.post('/api/auth/login', checkRateLimit, (req: Request, res: Response) => {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      res.status(400).json({ error: 'Ingresa tu usuario y contraseña.' });
      return;
    }

    const envPass = getEnvAdminPassword();
    const users = readUsers();
    const matchedUser = users.find((u) => u.username === username);

    // El passcode de entorno siempre tiene prioridad para la cuenta admin
    if (
      envPass.length > 0 &&
      (username === 'admin' || matchedUser?.role === 'admin') &&
      verifySecretConstantTime(password, envPass)
    ) {
      if (matchedUser) {
        matchedUser.lastLoginAt = new Date().toISOString();
        writeUsers(users);
        const pub = { ...toPublicUser(matchedUser), isEnvAdmin: true };
        res.json({ token: signSessionToken(pub), user: pub });
        return;
      }
      const envAdmin: PublicUser = {
        id: 'env_admin',
        username: 'admin',
        displayName: 'Administrador Principal',
        role: 'admin',
        active: true,
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
        isEnvAdmin: true,
      };
      res.json({ token: signSessionToken(envAdmin), user: envAdmin });
      return;
    }

    if (!matchedUser || !verifyPassword(password, matchedUser.passwordHash)) {
      res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
      return;
    }

    if (!matchedUser.active) {
      res.status(401).json({
        error:
          'Esta cuenta está desactivada. Solicita acceso a un administrador.',
      });
      return;
    }

    matchedUser.lastLoginAt = new Date().toISOString();
    writeUsers(users);

    const publicUser = toPublicUser(matchedUser);
    const token = signSessionToken(publicUser);
    res.json({ token, user: publicUser });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  app.post(
    '/api/auth/change-password',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const currentUser = req.authUser!;
      if (currentUser.isEnvAdmin && currentUser.id === 'env_admin') {
        res.status(400).json({
          error:
            'La contraseña principal administrada por variable de entorno se cambia en Configuración -> Secrets.',
        });
        return;
      }

      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');

      if (newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({
          error: 'La nueva contraseña debe tener al menos 6 caracteres.',
        });
        return;
      }

      const users = readUsers();
      const idx = users.findIndex((u) => u.id === currentUser.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }

      if (!verifyPassword(currentPassword, users[idx].passwordHash)) {
        res.status(401).json({ error: 'La contraseña actual es incorrecta.' });
        return;
      }

      users[idx].passwordHash = hashPassword(newPassword);
      writeUsers(users);
      res.json({ ok: true });
    }
  );

  // Administración de usuarios (solo Admin)
  app.get(
    '/api/users',
    requireAuth,
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      const users = readUsers().map(toPublicUser);
      res.json({ users });
    }
  );

  app.post(
    '/api/users',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const username = String(req.body?.username || '').trim().toLowerCase();
      const displayName = String(req.body?.displayName || '').trim();
      const role = req.body?.role;
      const password = String(req.body?.password || '');

      if (!isValidUsername(username)) {
        res.status(400).json({
          error:
            'Usuario inválido. Usa de 3 a 32 caracteres (letras, números, punto, guion o guion bajo).',
        });
        return;
      }
      if (displayName.length < 2 || displayName.length > 60) {
        res.status(400).json({
          error: 'El nombre debe tener entre 2 y 60 caracteres.',
        });
        return;
      }
      if (!isValidRole(role)) {
        res.status(400).json({ error: 'Rol inválido.' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({
          error: 'La contraseña inicial debe tener al menos 6 caracteres.',
        });
        return;
      }

      const users = readUsers();
      if (users.some((u) => u.username === username)) {
        res.status(409).json({
          error: `Ya existe una cuenta registrada con el usuario "${username}".`,
        });
        return;
      }

      const created: StoredUser = {
        id: `usr_${crypto.randomUUID()}`,
        username,
        displayName,
        role,
        passwordHash: hashPassword(password),
        active: true,
        createdAt: new Date().toISOString(),
        lastLoginAt: null,
      };

      users.push(created);
      writeUsers(users);
      res.status(201).json({ user: toPublicUser(created) });
    }
  );

  app.patch(
    '/api/users/:id',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }

      const target = users[idx];
      const nextDisplayName =
        req.body?.displayName !== undefined
          ? String(req.body.displayName).trim()
          : target.displayName;
      const nextRole =
        req.body?.role !== undefined ? req.body.role : target.role;
      const nextActive =
        req.body?.active !== undefined ? Boolean(req.body.active) : target.active;
      const nextPassword =
        req.body?.password !== undefined ? String(req.body.password) : '';

      if (nextDisplayName.length < 2 || nextDisplayName.length > 60) {
        res.status(400).json({
          error: 'El nombre debe tener entre 2 y 60 caracteres.',
        });
        return;
      }
      if (!isValidRole(nextRole)) {
        res.status(400).json({ error: 'Rol inválido.' });
        return;
      }
      if (
        nextPassword.length > 0 &&
        (nextPassword.length < 6 || nextPassword.length > 128)
      ) {
        res.status(400).json({
          error: 'La nueva contraseña debe tener al menos 6 caracteres.',
        });
        return;
      }

      const activeAdminsCount = users.filter(
        (u) => u.role === 'admin' && u.active
      ).length;
      const isRemovingLastAdmin =
        target.role === 'admin' &&
        target.active &&
        (nextRole !== 'admin' || !nextActive) &&
        activeAdminsCount <= 1 &&
        getEnvAdminPassword().length === 0;

      if (isRemovingLastAdmin) {
        res.status(400).json({
          error:
            'Debe permanecer al menos un administrador activo en el sistema.',
        });
        return;
      }

      users[idx] = {
        ...target,
        displayName: nextDisplayName,
        role: nextRole,
        active: nextActive,
        passwordHash:
          nextPassword.length > 0
            ? hashPassword(nextPassword)
            : target.passwordHash,
      };
      writeUsers(users);
      res.json({ user: toPublicUser(users[idx]) });
    }
  );

  app.delete(
    '/api/users/:id',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      if (req.authUser?.id === id) {
        res.status(400).json({
          error: 'No puedes eliminar tu propia sesión activa.',
        });
        return;
      }

      const users = readUsers();
      const target = users.find((u) => u.id === id);
      if (!target) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }

      const activeAdminsCount = users.filter(
        (u) => u.role === 'admin' && u.active
      ).length;
      if (
        target.role === 'admin' &&
        target.active &&
        activeAdminsCount <= 1 &&
        getEnvAdminPassword().length === 0
      ) {
        res.status(400).json({
          error: 'No puedes eliminar al último administrador activo.',
        });
        return;
      }

      const remaining = users.filter((u) => u.id !== id);
      writeUsers(remaining);
      res.json({ ok: true });
    }
  );

  // Gestión de datos de pago y acceso exclusivo por QR / NFC
  const PAYMENT_CONFIG_FILE = path.resolve(DATA_DIR, 'payment-config.json');

  interface StoredPaymentConfig {
    businessName: string;
    bankName: string;
    accountHolder: string;
    clabe: string;
    accountNumber: string;
    referenceHint: string;
    notes: string;
    whatsappNumber: string;
    transferEnabled: boolean;
    cardEnabled: boolean;
    cashEnabled: boolean;
    qrNfcEnabled: boolean;
    accessToken: string;
    updatedAt: string;
  }

  function defaultPaymentConfig(): StoredPaymentConfig {
    return {
      businessName: 'La fuentecita',
      bankName: '',
      accountHolder: 'La fuentecita',
      clabe: '',
      accountNumber: '',
      referenceHint: 'Consumo La fuentecita',
      notes:
        'Al realizar tu transferencia SPEI, muestra tu comprobante al mesero o en caja.',
      whatsappNumber: '',
      transferEnabled: true,
      cardEnabled: true,
      cashEnabled: true,
      qrNfcEnabled: true,
      accessToken: crypto.randomBytes(18).toString('base64url'),
      updatedAt: new Date().toISOString(),
    };
  }

  function readPaymentConfig(): StoredPaymentConfig {
    ensureDataDir();
    if (!fs.existsSync(PAYMENT_CONFIG_FILE)) {
      const initial = defaultPaymentConfig();
      writePaymentConfig(initial);
      return initial;
    }
    try {
      const raw = fs.readFileSync(PAYMENT_CONFIG_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      const base = defaultPaymentConfig();
      return {
        ...base,
        ...parsed,
        accessToken:
          typeof parsed?.accessToken === 'string' &&
          parsed.accessToken.length >= 16
            ? parsed.accessToken
            : base.accessToken,
      };
    } catch {
      return defaultPaymentConfig();
    }
  }

  function writePaymentConfig(config: StoredPaymentConfig): void {
    ensureDataDir();
    const resolved = path.resolve(PAYMENT_CONFIG_FILE);
    if (!resolved.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Ruta de configuración de pago inválida');
    }
    const tmpFile = `${resolved}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(config, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tmpFile, resolved);
  }

  app.get(
    '/api/payment-config',
    requireAuth,
    (_req: AuthenticatedRequest, res: Response) => {
      const config = readPaymentConfig();
      res.json({ config });
    }
  );

  app.put(
    '/api/payment-config',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (
        !req.authUser ||
        (req.authUser.role !== 'admin' && req.authUser.role !== 'gerente')
      ) {
        res.status(403).json({
          error:
            'Solo administradores o gerentes pueden modificar los datos de pago.',
        });
        return;
      }

      const current = readPaymentConfig();
      const businessName = String(req.body?.businessName || 'La fuentecita')
        .trim()
        .slice(0, 80);
      const bankName = String(req.body?.bankName || '')
        .trim()
        .slice(0, 80);
      const accountHolder = String(req.body?.accountHolder || '')
        .trim()
        .slice(0, 100);
      const clabe = String(req.body?.clabe || '')
        .replace(/[^\d\s-]/g, '')
        .trim()
        .slice(0, 26);
      const accountNumber = String(req.body?.accountNumber || '')
        .replace(/[^\d\s-]/g, '')
        .trim()
        .slice(0, 26);
      const referenceHint = String(req.body?.referenceHint || '')
        .trim()
        .slice(0, 80);
      const notes = String(req.body?.notes || '')
        .trim()
        .slice(0, 280);
      const whatsappNumber = String(req.body?.whatsappNumber || '')
        .replace(/[^\d]/g, '')
        .slice(0, 15);

      const updated: StoredPaymentConfig = {
        ...current,
        businessName: businessName || 'La fuentecita',
        bankName,
        accountHolder: accountHolder || 'La fuentecita',
        clabe,
        accountNumber,
        referenceHint,
        notes,
        whatsappNumber,
        transferEnabled: Boolean(req.body?.transferEnabled),
        cardEnabled: Boolean(req.body?.cardEnabled),
        cashEnabled: Boolean(req.body?.cashEnabled),
        qrNfcEnabled:
          req.body?.qrNfcEnabled !== undefined
            ? Boolean(req.body.qrNfcEnabled)
            : current.qrNfcEnabled,
        updatedAt: new Date().toISOString(),
      };

      writePaymentConfig(updated);
      res.json({ config: updated });
    }
  );

  app.post(
    '/api/payment-config/rotate-token',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      if (
        !req.authUser ||
        (req.authUser.role !== 'admin' && req.authUser.role !== 'gerente')
      ) {
        res.status(403).json({
          error:
            'Solo administradores o gerentes pueden regenerar el código QR/NFC.',
        });
        return;
      }

      const current = readPaymentConfig();
      const updated: StoredPaymentConfig = {
        ...current,
        accessToken: crypto.randomBytes(18).toString('base64url'),
        updatedAt: new Date().toISOString(),
      };
      writePaymentConfig(updated);
      res.json({ config: updated });
    }
  );

  // Ventana pública exclusiva para clientes con código QR o etiqueta NFC válida
  app.get('/api/public/payment-info', (req: Request, res: Response) => {
    const providedToken = String(req.query?.k || '').trim();
    const rawMesa = String(req.query?.mesa || '').trim();
    const mesa = rawMesa.replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s._-]/g, '').slice(0, 24);

    const config = readPaymentConfig();

    if (!config.qrNfcEnabled) {
      res.status(401).json({
        error:
          'El acceso de pagos para clientes está pausado temporalmente por el establecimiento.',
      });
      return;
    }

    if (
      !providedToken ||
      !verifySecretConstantTime(providedToken, config.accessToken)
    ) {
      res.status(401).json({
        error:
          'Acceso exclusivo para clientes mediante el código QR o etiqueta NFC oficial de La fuentecita.',
      });
      return;
    }

    res.json({
      info: {
        businessName: config.businessName,
        bankName: config.bankName,
        accountHolder: config.accountHolder,
        clabe: config.clabe,
        accountNumber: config.accountNumber,
        referenceHint: config.referenceHint,
        notes: config.notes,
        whatsappNumber: config.whatsappNumber,
        transferEnabled: config.transferEnabled,
        cardEnabled: config.cardEnabled,
        cashEnabled: config.cashEnabled,
        mesa: mesa || undefined,
        updatedAt: config.updatedAt,
      },
    });
  });

  // Persistencia de hoja de cálculo vinculada en el servidor
  const SHEET_CONNECTION_FILE = path.resolve(DATA_DIR, 'sheet-connection.json');

  interface StoredSheetConnection {
    spreadsheetId: string;
    spreadsheetUrl: string;
    title: string;
    updatedAt: string;
  }

  function readSheetConnection(): StoredSheetConnection | null {
    ensureDataDir();
    if (!fs.existsSync(SHEET_CONNECTION_FILE)) {
      return null;
    }
    try {
      const raw = fs.readFileSync(SHEET_CONNECTION_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (
        typeof parsed?.spreadsheetId === 'string' &&
        /^[a-zA-Z0-9_-]{10,120}$/.test(parsed.spreadsheetId)
      ) {
        return {
          spreadsheetId: parsed.spreadsheetId,
          spreadsheetUrl: String(parsed.spreadsheetUrl || ''),
          title: String(parsed.title || ''),
          updatedAt: String(parsed.updatedAt || new Date().toISOString()),
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  function writeSheetConnection(conn: StoredSheetConnection): void {
    ensureDataDir();
    const resolved = path.resolve(SHEET_CONNECTION_FILE);
    if (!resolved.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Ruta de hoja vinculada inválida');
    }
    const tmpFile = `${resolved}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(conn, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tmpFile, resolved);
  }

  app.get(
    '/api/sheet-connection',
    requireAuth,
    (_req: AuthenticatedRequest, res: Response) => {
      res.json({ connection: readSheetConnection() });
    }
  );

  app.put(
    '/api/sheet-connection',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const spreadsheetId = String(req.body?.spreadsheetId || '').trim();
      if (!/^[a-zA-Z0-9_-]{10,120}$/.test(spreadsheetId)) {
        res.status(400).json({ error: 'ID de hoja de cálculo inválido.' });
        return;
      }
      const title = String(req.body?.title || '').trim().slice(0, 140);
      const rawUrl = String(req.body?.spreadsheetUrl || '').trim();
      const spreadsheetUrl = rawUrl.startsWith('https://docs.google.com/')
        ? rawUrl.slice(0, 300)
        : `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

      const saved: StoredSheetConnection = {
        spreadsheetId,
        spreadsheetUrl,
        title,
        updatedAt: new Date().toISOString(),
      };
      writeSheetConnection(saved);
      res.json({ connection: saved });
    }
  );

  // Almacenamiento operativo local en servidor (permite operar todas las pestañas sin vincular Google Sheets)
  const OPERATIONAL_DATA_FILE = path.resolve(
    DATA_DIR,
    'operational-data.json'
  );

  interface StoredSaleEntry {
    id: string;
    fecha: string;
    categoria: string;
    ordenes: number;
    ingresos: number;
    costoInsumos: number;
    canal: string;
    notas: string;
  }

  interface StoredInventoryItem {
    id: string;
    insumo: string;
    categoria: string;
    stockActual: number;
    unidad: string;
    stockMinimo: number;
    costoUnitario: number;
    proveedor: string;
    ultimaActualizacion: string;
  }

  interface StoredRecipeItem {
    id: string;
    platillo: string;
    categoria: string;
    porcionesLote: number;
    costoLote: number;
    costoPorcion: number;
    precioVenta: number;
    ingredientesClave: string;
  }

  interface StoredCashClosure {
    id: string;
    fecha: string;
    turno: string;
    ventasEfectivo: number;
    ventasTarjeta: number;
    ventasTransferencia: number;
    gastosCaja: number;
    efectivoContado: number;
    diferencia: number;
    responsable: string;
    estado: string;
  }

  interface StoredOperationalData {
    sales: StoredSaleEntry[];
    inventory: StoredInventoryItem[];
    recipes: StoredRecipeItem[];
    closures: StoredCashClosure[];
    updatedAt: string;
  }

  function emptyOperationalData(): StoredOperationalData {
    return {
      sales: [],
      inventory: [],
      recipes: [],
      closures: [],
      updatedAt: new Date().toISOString(),
    };
  }

  function readOperationalData(): StoredOperationalData {
    ensureDataDir();
    if (!fs.existsSync(OPERATIONAL_DATA_FILE)) {
      return emptyOperationalData();
    }
    try {
      const raw = fs.readFileSync(OPERATIONAL_DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        sales: Array.isArray(parsed?.sales) ? parsed.sales : [],
        inventory: Array.isArray(parsed?.inventory) ? parsed.inventory : [],
        recipes: Array.isArray(parsed?.recipes) ? parsed.recipes : [],
        closures: Array.isArray(parsed?.closures) ? parsed.closures : [],
        updatedAt:
          typeof parsed?.updatedAt === 'string'
            ? parsed.updatedAt
            : new Date().toISOString(),
      };
    } catch {
      return emptyOperationalData();
    }
  }

  function writeOperationalData(data: StoredOperationalData): void {
    ensureDataDir();
    const resolved = path.resolve(OPERATIONAL_DATA_FILE);
    if (!resolved.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Ruta de almacenamiento operativo inválida');
    }
    const payload: StoredOperationalData = {
      ...data,
      updatedAt: new Date().toISOString(),
    };
    const tmpFile = `${resolved}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tmpFile, resolved);
  }

  function toClientDataset(data: StoredOperationalData) {
    return {
      sales: data.sales.map((item, idx) => ({ ...item, rowNumber: idx + 2 })),
      inventory: data.inventory.map((item, idx) => ({
        ...item,
        rowNumber: idx + 2,
      })),
      recipes: data.recipes.map((item, idx) => ({
        ...item,
        rowNumber: idx + 2,
      })),
      closures: data.closures.map((item, idx) => ({
        ...item,
        rowNumber: idx + 2,
      })),
    };
  }

  function cleanOpText(val: unknown, maxLen = 120): string {
    return String(val ?? '')
      .trim()
      .slice(0, maxLen);
  }

  function cleanOpNum(val: unknown, min = 0): number {
    const num = Number(val);
    if (!Number.isFinite(num)) return min;
    return Math.max(min, Number(num.toFixed(2)));
  }

  function cleanSignedNum(val: unknown): number {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    return Number(num.toFixed(2));
  }

  function parseSalePayload(
    body: Record<string, unknown>,
    fallbackId?: string
  ): StoredSaleEntry | string {
    const fecha = cleanOpText(body?.fecha, 20);
    if (!fecha) return 'La fecha de la venta es obligatoria.';
    const categoria = cleanOpText(body?.categoria, 60) || 'General';
    const ordenes = Math.round(cleanOpNum(body?.ordenes, 0));
    const ingresos = cleanOpNum(body?.ingresos, 0);
    const costoInsumos = cleanOpNum(body?.costoInsumos, 0);
    const canal = cleanOpText(body?.canal, 40) || 'Salón';
    const notas = cleanOpText(body?.notas, 240);
    const id =
      fallbackId ||
      cleanOpText(body?.id, 40) ||
      `V-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    return { id, fecha, categoria, ordenes, ingresos, costoInsumos, canal, notas };
  }

  function parseInventoryPayload(
    body: Record<string, unknown>,
    fallbackId?: string
  ): StoredInventoryItem | string {
    const insumo = cleanOpText(body?.insumo, 80);
    if (!insumo) return 'El nombre del insumo es obligatorio.';
    const categoria = cleanOpText(body?.categoria, 60) || 'Despensa';
    const stockActual = cleanOpNum(body?.stockActual, 0);
    const unidad = cleanOpText(body?.unidad, 24) || 'kg';
    const stockMinimo = cleanOpNum(body?.stockMinimo, 0);
    const costoUnitario = cleanOpNum(body?.costoUnitario, 0);
    const proveedor = cleanOpText(body?.proveedor, 80);
    const ultimaActualizacion =
      cleanOpText(body?.ultimaActualizacion, 20) ||
      new Date().toISOString().slice(0, 10);
    const id =
      fallbackId ||
      cleanOpText(body?.id, 40) ||
      `INV-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    return {
      id,
      insumo,
      categoria,
      stockActual,
      unidad,
      stockMinimo,
      costoUnitario,
      proveedor,
      ultimaActualizacion,
    };
  }

  function parseRecipePayload(
    body: Record<string, unknown>,
    fallbackId?: string
  ): StoredRecipeItem | string {
    const platillo = cleanOpText(body?.platillo, 80);
    if (!platillo) return 'El nombre del platillo es obligatorio.';
    const categoria = cleanOpText(body?.categoria, 60) || 'Platos de Fondo';
    const porcionesLote = Math.max(1, Math.round(cleanOpNum(body?.porcionesLote, 1)));
    const costoLote = cleanOpNum(body?.costoLote, 0);
    const rawPorcion = cleanOpNum(body?.costoPorcion, 0);
    const costoPorcion =
      rawPorcion > 0
        ? rawPorcion
        : Number((costoLote / porcionesLote).toFixed(2));
    const precioVenta = cleanOpNum(body?.precioVenta, 0);
    const ingredientesClave = cleanOpText(body?.ingredientesClave, 240);
    const id =
      fallbackId ||
      cleanOpText(body?.id, 40) ||
      `REC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    return {
      id,
      platillo,
      categoria,
      porcionesLote,
      costoLote,
      costoPorcion,
      precioVenta,
      ingredientesClave,
    };
  }

  function parseClosurePayload(
    body: Record<string, unknown>,
    fallbackId?: string
  ): StoredCashClosure | string {
    const fecha = cleanOpText(body?.fecha, 20);
    if (!fecha) return 'La fecha del cierre es obligatoria.';
    const turno = cleanOpText(body?.turno, 40) || 'Completo';
    const ventasEfectivo = cleanOpNum(body?.ventasEfectivo, 0);
    const ventasTarjeta = cleanOpNum(body?.ventasTarjeta, 0);
    const ventasTransferencia = cleanOpNum(body?.ventasTransferencia, 0);
    const gastosCaja = cleanOpNum(body?.gastosCaja, 0);
    const efectivoContado = cleanOpNum(body?.efectivoContado, 0);
    const diferencia =
      body?.diferencia !== undefined
        ? cleanSignedNum(body.diferencia)
        : Number((efectivoContado - (ventasEfectivo - gastosCaja)).toFixed(2));
    const responsable = cleanOpText(body?.responsable, 60);
    const estado = cleanOpText(body?.estado, 40) || 'Cuadrado';
    const id =
      fallbackId ||
      cleanOpText(body?.id, 40) ||
      `CAJ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    return {
      id,
      fecha,
      turno,
      ventasEfectivo,
      ventasTarjeta,
      ventasTransferencia,
      gastosCaja,
      efectivoContado,
      diferencia,
      responsable,
      estado,
    };
  }

  app.get(
    '/api/operations/data',
    requireAuth,
    (_req: AuthenticatedRequest, res: Response) => {
      const stored = readOperationalData();
      res.json({ dataset: toClientDataset(stored), updatedAt: stored.updatedAt });
    }
  );

  app.post(
    '/api/operations/clear',
    requireAuth,
    (_req: AuthenticatedRequest, res: Response) => {
      const empty = emptyOperationalData();
      writeOperationalData(empty);
      res.json({ dataset: toClientDataset(empty), updatedAt: empty.updatedAt });
    }
  );

  // Ventas locales
  app.post(
    '/api/operations/sales',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = parseSalePayload(req.body || {});
      if (typeof parsed === 'string') {
        res.status(400).json({ error: parsed });
        return;
      }
      const data = readOperationalData();
      data.sales.push(parsed);
      writeOperationalData(data);
      res.status(201).json({ dataset: toClientDataset(data) });
    }
  );

  app.put(
    '/api/operations/sales/:id',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const data = readOperationalData();
      const idx = data.sales.findIndex((s) => s.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Registro de venta no encontrado.' });
        return;
      }
      const parsed = parseSalePayload(req.body || {}, id);
      if (typeof parsed === 'string') {
        res.status(400).json({ error: parsed });
        return;
      }
      data.sales[idx] = parsed;
      writeOperationalData(data);
      res.json({ dataset: toClientDataset(data) });
    }
  );

  app.delete(
    '/api/operations/sales/:id',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const data = readOperationalData();
      const next = data.sales.filter((s) => s.id !== id);
      if (next.length === data.sales.length) {
        res.status(404).json({ error: 'Registro de venta no encontrado.' });
        return;
      }
      data.sales = next;
      writeOperationalData(data);
      res.json({ dataset: toClientDataset(data) });
    }
  );

  // Inventario local
  app.post(
    '/api/operations/inventory',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = parseInventoryPayload(req.body || {});
      if (typeof parsed === 'string') {
        res.status(400).json({ error: parsed });
        return;
      }
      const data = readOperationalData();
      data.inventory.push(parsed);
      writeOperationalData(data);
      res.status(201).json({ dataset: toClientDataset(data) });
    }
  );

  app.put(
    '/api/operations/inventory/:id',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const data = readOperationalData();
      const idx = data.inventory.findIndex((i) => i.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Insumo no encontrado.' });
        return;
      }
      const parsed = parseInventoryPayload(req.body || {}, id);
      if (typeof parsed === 'string') {
        res.status(400).json({ error: parsed });
        return;
      }
      data.inventory[idx] = parsed;
      writeOperationalData(data);
      res.json({ dataset: toClientDataset(data) });
    }
  );

  app.delete(
    '/api/operations/inventory/:id',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const data = readOperationalData();
      const next = data.inventory.filter((i) => i.id !== id);
      if (next.length === data.inventory.length) {
        res.status(404).json({ error: 'Insumo no encontrado.' });
        return;
      }
      data.inventory = next;
      writeOperationalData(data);
      res.json({ dataset: toClientDataset(data) });
    }
  );

  // Recetas locales
  app.post(
    '/api/operations/recipes',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = parseRecipePayload(req.body || {});
      if (typeof parsed === 'string') {
        res.status(400).json({ error: parsed });
        return;
      }
      const data = readOperationalData();
      data.recipes.push(parsed);
      writeOperationalData(data);
      res.status(201).json({ dataset: toClientDataset(data) });
    }
  );

  app.put(
    '/api/operations/recipes/:id',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const data = readOperationalData();
      const idx = data.recipes.findIndex((r) => r.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Receta no encontrada.' });
        return;
      }
      const parsed = parseRecipePayload(req.body || {}, id);
      if (typeof parsed === 'string') {
        res.status(400).json({ error: parsed });
        return;
      }
      data.recipes[idx] = parsed;
      writeOperationalData(data);
      res.json({ dataset: toClientDataset(data) });
    }
  );

  app.delete(
    '/api/operations/recipes/:id',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const data = readOperationalData();
      const next = data.recipes.filter((r) => r.id !== id);
      if (next.length === data.recipes.length) {
        res.status(404).json({ error: 'Receta no encontrada.' });
        return;
      }
      data.recipes = next;
      writeOperationalData(data);
      res.json({ dataset: toClientDataset(data) });
    }
  );

  // Cierres de caja locales
  app.post(
    '/api/operations/closures',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const parsed = parseClosurePayload(req.body || {});
      if (typeof parsed === 'string') {
        res.status(400).json({ error: parsed });
        return;
      }
      const data = readOperationalData();
      data.closures.push(parsed);
      writeOperationalData(data);
      res.status(201).json({ dataset: toClientDataset(data) });
    }
  );

  app.put(
    '/api/operations/closures/:id',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const data = readOperationalData();
      const idx = data.closures.findIndex((c) => c.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Cierre de caja no encontrado.' });
        return;
      }
      const parsed = parseClosurePayload(req.body || {}, id);
      if (typeof parsed === 'string') {
        res.status(400).json({ error: parsed });
        return;
      }
      data.closures[idx] = parsed;
      writeOperationalData(data);
      res.json({ dataset: toClientDataset(data) });
    }
  );

  app.delete(
    '/api/operations/closures/:id',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { id } = req.params;
      const data = readOperationalData();
      const next = data.closures.filter((c) => c.id !== id);
      if (next.length === data.closures.length) {
        res.status(404).json({ error: 'Cierre de caja no encontrado.' });
        return;
      }
      data.closures = next;
      writeOperationalData(data);
      res.json({ dataset: toClientDataset(data) });
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`La fuentecita server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
