const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// JWT claims establish identity; current database state establishes access.
const authenticateToken = async (token, secret) => {
  let claims;
  try {
    claims = jwt.verify(token, secret);
    if (!claims || typeof claims.id !== 'string' || !claims.id) throw new Error();
  } catch {
    throw { statusCode: 401, message: 'Invalid or expired token' };
  }
  const user = await prisma.user.findUnique({
    where: { id: claims.id },
    select: {
      id: true, name: true, email: true, role: true, branchId: true, isActive: true,
      allowedBranches: { select: { branchId: true } },
    },
  });
  if (!user || !user.isActive) {
    throw { statusCode: 401, message: 'Account is inactive or unavailable' };
  }
  return { user, expiresAt: claims.exp };
};

module.exports = { authenticateToken };
