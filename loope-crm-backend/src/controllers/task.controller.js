const taskService = require('../services/task.service');
const { success, error } = require('../utils/response');

/**
 * List Tasks
 */
const getTasks = async (req, res, next) => {
  try {
    const tasks = await taskService.getTasks(req.query, req.user);
    return success(res, tasks);
  } catch (err) {
    next(err);
  }
};

/**
 * Create Task
 */
const createTask = async (req, res, next) => {
  try {
    const task = await taskService.createTask(req.body, req.user);
    return success(res, task, 'Task created successfully', 201);
  } catch (err) {
    next(err);
  }
};

/**
 * Update Task
 */
const updateTask = async (req, res, next) => {
  try {
    const task = await taskService.updateTask(req.params.id, req.body, req.user);
    return success(res, task, 'Task updated successfully');
  } catch (err) {
    next(err);
  }
};

/**
 * Complete Task
 */
const completeTask = async (req, res, next) => {
  try {
    const task = await taskService.completeTask(req.params.id, req.user);
    return success(res, task, 'Task marked as completed');
  } catch (err) {
    next(err);
  }
};

/**
 * Uncomplete Task
 */
const uncompleteTask = async (req, res, next) => {
  try {
    const task = await taskService.uncompleteTask(req.params.id, req.user);
    return success(res, task, 'Task marked as pending');
  } catch (err) {
    next(err);
  }
};

/**
 * Delete Task
 */
const deleteTask = async (req, res, next) => {
  try {
    await taskService.deleteTask(req.params.id, req.user);
    return success(res, null, 'Task deleted successfully');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getTasks,
  createTask,
  updateTask,
  completeTask,
  uncompleteTask,
  deleteTask
};
