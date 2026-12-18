const express = require('express');
const { body } = require('express-validator');
const taskController = require('../controllers/task.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');

const router = express.Router();

/**
 * @route GET /api/tasks
 * @desc Get all tasks (Visibility logic apply)
 */
router.get('/', authenticate, taskController.getTasks);

/**
 * @route POST /api/tasks
 * @desc Create new task
 */
router.post(
  '/',
  authenticate,
  [
    body('title').notEmpty().withMessage('Title is required'),
    body('assignedToId').notEmpty().withMessage('Assigned User ID is required'),
    body('priority').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
    body('dueDate').optional().isISO8601().withMessage('Invalid date format')
  ],
  validate,
  taskController.createTask
);

/**
 * @route PUT /api/tasks/:id
 * @desc Update task details
 */
router.put('/:id', authenticate, taskController.updateTask);

/**
 * @route PATCH /api/tasks/:id/complete
 * @desc Mark task as completed
 */
router.patch('/:id/complete', authenticate, taskController.completeTask);

/**
 * @route PATCH /api/tasks/:id/uncomplete
 * @desc Mark task as incomplete
 */
router.patch('/:id/uncomplete', authenticate, taskController.uncompleteTask);

/**
 * @route DELETE /api/tasks/:id
 * @desc Delete task
 */
router.delete('/:id', authenticate, taskController.deleteTask);

module.exports = router;
