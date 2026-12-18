const productService = require('../services/product.service');
const { success, error } = require('../utils/response');

const getProducts = async (req, res, next) => {
  try {
    const result = await productService.getProducts(req.query, req.user, req);
    return res.status(200).json({
      success: true,
      message: 'Products retrieved successfully',
      data: result.products,
      pagination: result.pagination
    });
  } catch (err) {
    next(err);
  }
};


const getProductById = async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id, req.user);
    return success(res, product);
  } catch (err) {
    next(err);
  }
};

const createProduct = async (req, res, next) => {
  try {
    const product = await productService.createProduct(req.body, req.user);
    return success(res, product, 'Product created successfully', 201);
  } catch (err) {
    next(err);
  }
};

const updateProduct = async (req, res, next) => {
  try {
    const product = await productService.updateProduct(req.params.id, req.body, req.user);
    return success(res, product, 'Product updated successfully');
  } catch (err) {
    next(err);
  }
};

const deleteProduct = async (req, res, next) => {
  try {
    await productService.deleteProduct(req.params.id, req.user);
    return success(res, null, 'Product deleted successfully');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct
};
