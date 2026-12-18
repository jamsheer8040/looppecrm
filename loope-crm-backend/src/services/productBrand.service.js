const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const getBrands = async () => {
  return await prisma.productbrand.findMany({
    orderBy: { name: 'asc' }
  });
};

const createBrand = async (data) => {
  try {
    return await prisma.productbrand.create({
      data
    });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new Error('Brand with this name already exists');
    }
    throw err;
  }
};

const updateBrand = async (id, data) => {
  return await prisma.productbrand.update({
    where: { id },
    data
  });
};

const deleteBrand = async (id) => {
  return await prisma.productbrand.delete({
    where: { id }
  });
};

module.exports = {
  getBrands,
  createBrand,
  updateBrand,
  deleteBrand
};
