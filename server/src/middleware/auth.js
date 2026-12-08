import jwt from 'jsonwebtoken';

// How long a login lasts before the user has to sign in again.
const TOKEN_LIFETIME = '7d';

// Create a signed token holding the user's id and role.
export function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: TOKEN_LIFETIME,
  });
}

// Require a valid login. Adds req.user = { id, role } for the route to use.
//   router.get('/something', requireAuth, (req, res) => { req.user.id ... })
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Please log in.' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.id, role: payload.role };
    next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please log in again.' });
  }
}

// Require a login AND one of the given roles ('customer', 'technician', 'admin').
//   router.get('/feed', requireRole('technician'), handler)
export function requireRole(...roles) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: 'You do not have access to this page.' });
      }
      next();
    });
  };
}
