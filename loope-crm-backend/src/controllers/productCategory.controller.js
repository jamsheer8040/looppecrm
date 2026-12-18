const productCategoryService = require('../services/productCategory.service');
const { success } = require('../utils/response');

const getCategories = async (req, res, next) => {
  try {
    const categories = await productCategoryService.getCategories();
    return success(res, categories);
  } catch (err) {
    next(err);
  }
};

const createCategory = async (req, res, next) => {
  try {
    const category = await productCategoryService.createCategory(req.body);
    return success(res, category, 'Category created successfully', 201);
  } catch (err) {
    next(err);
  }
};

const updateCategory = async (req, res, next) => {
  try {
    const category = await productCategoryService.updateCategory(req.params.id, req.body);
    return success(res, category, 'Category updated successfully');
  } catch (err) {
    next(err);
  }
};

const deleteCategory = async (req, res, next) => {
  try {
    await productCategoryService.deleteCategory(req.params.id);
    return success(res, null, 'Category deleted successfully');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory
};
