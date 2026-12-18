const express = require('express');
const productCategoryController = require('../controllers/productCategory.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/', authenticate, productCategoryController.getCategories);
router.post('/', authenticate, authorize('SUPER', 'ADMIN', 'MANAGER'), productCategoryController.createCategory);
router.put('/:id', authenticate, authorize('SUPER', 'ADMIN', 'MANAGER'), productCategoryController.updateCategory);
router.delete('/:id', authenticate, authorize('SUPER', 'ADMIN', 'MANAGER'), productCategoryController.deleteCategory);

module.exports = router;
