const productBrandService = require('../services/productBrand.service');
const { success } = require('../utils/response');

const getBrands = async (req, res, next) => {
  try {
    const brands = await productBrandService.getBrands();
    return success(res, brands);
  } catch (err) {
    next(err);
  }
};

const createBrand = async (req, res, next) => {
  try {
    const brand = await productBrandService.createBrand(req.body);
    return success(res, brand, 'Brand created successfully', 201);
  } catch (err) {
    next(err);
  }
};

const updateBrand = async (req, res, next) => {
  try {
    const brand = await productBrandService.updateBrand(req.params.id, req.body);
    return success(res, brand, 'Brand updated successfully');
  } catch (err) {
    next(err);
  }
};

const deleteBrand = async (req, res, next) => {
  try {
    await productBrandService.deleteBrand(req.params.id);
    return success(res, null, 'Brand deleted successfully');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getBrands,
  createBrand,
  updateBrand,
  deleteBrand
};
