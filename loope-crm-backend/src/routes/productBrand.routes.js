const express = require('express');
const productBrandController = require('../controllers/productBrand.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(authenticate);

// Authenticated users can read and create brands (agents can add new brands on the fly)
router.get('/', productBrandController.getBrands);
router.post('/', productBrandController.createBrand);

router.put('/:id', authorize('ADMIN', 'MANAGER'), productBrandController.updateBrand);
router.delete('/:id', authorize('ADMIN', 'MANAGER'), productBrandController.deleteBrand);

module.exports = router;
