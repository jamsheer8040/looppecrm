const express = require('express');
const productController = require('../controllers/product.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/', authenticate, productController.getProducts);
router.get('/:id', authenticate, productController.getProductById);
router.post('/', authenticate, authorize('SUPER', 'ADMIN', 'MANAGER'), productController.createProduct);
router.put('/:id', authenticate, authorize('SUPER', 'ADMIN', 'MANAGER'), productController.updateProduct);
router.delete('/:id', authenticate, authorize('SUPER', 'ADMIN', 'MANAGER'), productController.deleteProduct);

module.exports = router;
