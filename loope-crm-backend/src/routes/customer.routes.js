const express = require('express');
const { body } = require('express-validator');
const customerController = require('../controllers/customer.controller');
const { authenticate } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');

const router = express.Router();

router.use(authenticate);

router.get('/', customerController.getCustomers);

router.post(
  '/',
  [
    body('name').notEmpty().withMessage('Customer Name is required')
  ],
  validate,
  customerController.createCustomer
);

router.get('/:id', customerController.getCustomerById);


router.get('/:id/statement', customerController.getCustomerStatement);
router.get('/:id/product-abstract', customerController.getCustomerProductAbstract);
router.post('/:id/documents', customerController.createCustomerDocument);
router.delete('/documents/:docId', customerController.deleteCustomerDocument);
router.post('/documents/:docId/send-alert', customerController.sendDocumentExpiryAlert);

router.patch(
  '/:id',
  [
    body('email').optional().isEmail().withMessage('Must be a valid email'),
    body('name').optional().notEmpty().withMessage('Name cannot be empty'),
    body('status').optional().isIn(['APPROVED', 'UNAPPROVED']).withMessage('Invalid status')
  ],
  validate,
  customerController.updateCustomer
);

router.delete('/:id', customerController.deleteCustomer);

module.exports = router;
