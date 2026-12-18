const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const getCategories = async () => {
  return await prisma.productcategory.findMany({
    orderBy: { name: 'asc' }
  });
};

const createCategory = async (data) => {
  try {
    return await prisma.productcategory.create({
      data
    });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new Error('Category with this name already exists');
    }
    throw err;
  }
};

const updateCategory = async (id, data) => {
  return await prisma.productcategory.update({
    where: { id },
    data
  });
};

const deleteCategory = async (id) => {
  // Optional: Check if products exist in this category before deleting
  return await prisma.productcategory.delete({
    where: { id }
  });
};

module.exports = {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory
};
