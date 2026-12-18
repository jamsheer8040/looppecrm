const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, getBranchId, assertBranchAccess } = require('../utils/branchScope');

const productFields = new Set(['name', 'description', 'sku', 'unitPrice', 'unitCost', 'categoryId', 'brandId', 'isActive', 'branchId', 'warrantyMonths']);
const validateProductFields = data => {
  if (Object.keys(data).some(key => !productFields.has(key) || (data[key] !== null && typeof data[key] === 'object'))) {
    throw { message: 'Unsupported product field', statusCode: 400 };
  }
  // Blank = use the default warranty from Settings → Service.
  if ('warrantyMonths' in data) {
    if (data.warrantyMonths === '' || data.warrantyMonths == null) data.warrantyMonths = null;
    else if (!Number.isInteger(Number(data.warrantyMonths)) || Number(data.warrantyMonths) < 0 || Number(data.warrantyMonths) > 120) throw { message: 'Warranty must be 0 to 120 months', statusCode: 400 };
    else data.warrantyMonths = Number(data.warrantyMonths);
  }
};

const getProducts = async ({ search, category, brand, branchId, isActive, page = 1, limit = 50 }, user, req = null) => {
  const skip = (page - 1) * limit;
  const filter = branchFilter(user, req);
  const where = {
    AND: [filter]
  };

  if (branchId) {
    where.AND.push({ branchId });
  }


  if (category) where.AND.push({ categoryId: category });
  if (brand) where.AND.push({ brandId: brand });
  if (isActive !== undefined) where.AND.push({ isActive: isActive === 'true' });

  if (search) {
    where.AND.push({
      OR: [
        { name: { contains: search } },
        { sku: { contains: search } },
        { description: { contains: search } }
      ]
    });
  }

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { name: 'asc' },
      include: {
        branch: { select: { id: true, name: true, code: true } },
        category: true,
        brand: true
      }
    }),
    prisma.product.count({ where })
  ]);

  return {
    products,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

const getProductById = async (id, user) => {
  const product = await prisma.product.findUnique({
    where: { id },
    include: { branch: true, category: true, brand: true }
  });
  if (!product) throw new Error('Product not found');
  assertBranchAccess(product, user);
  return product;
};

const createProduct = async (data, user) => {
  validateProductFields(data);
  const { categoryId, brandId, ...rest } = data;
  return await prisma.product.create({
    data: {
      ...rest,
      categoryId: categoryId === '' ? null : categoryId,
      brandId: brandId === '' ? null : brandId,
      branchId: getBranchId(user, null, data.branchId)
    }
  });
};

const updateProduct = async (id, data, user) => {
  validateProductFields(data);
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) throw new Error('Product not found');
  assertBranchAccess(product, user);
  if (data.branchId !== undefined && data.branchId !== product.branchId) {
    throw { message: 'Products cannot be moved between branches', statusCode: 400 };
  }
  
  const { categoryId, brandId, ...rest } = data;
  return await prisma.product.update({
    where: { id },
    data: {
      ...rest,
      categoryId: categoryId === '' ? null : categoryId,
      brandId: brandId === '' ? null : brandId
    }
  });
};

const deleteProduct = async (id, user) => {
  const product = await getProductById(id, user);
  return await prisma.product.delete({ where: { id: product.id, branchId: product.branchId } });
};

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct
};
