const express = require('express');
const router = express.Router();
const warehouseService = require('../services/warehouseService');

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

router.get('/state', asyncHandler(async (req, res) => {
  const state = await warehouseService.getState();
  res.json(state);
}));

router.post('/orders', asyncHandler(async (req, res) => {
  const order = await warehouseService.createOrder(req.body.customer_name, req.body.order_date);
  res.status(201).json(order);
}));

router.put('/orders/:id', asyncHandler(async (req, res) => {
  const updated = await warehouseService.updateOrder(req.params.id, req.body.customer_name, req.body.order_date);
  res.json(updated);
}));

router.delete('/orders/:id', asyncHandler(async (req, res) => {
  const result = await warehouseService.deleteOrder(req.params.id);
  res.json(result);
}));

router.post('/orders/:orderId/items', asyncHandler(async (req, res) => {
  const item = await warehouseService.addOrderItem(
    req.params.orderId,
    req.body.product_id,
    req.body.quantity
  );
  res.status(201).json(item);
}));

router.put('/items/:id', asyncHandler(async (req, res) => {
  const updated = await warehouseService.updateOrderItem(
    req.params.id,
    req.body.product_id,
    req.body.quantity
  );
  res.json(updated);
}));

router.patch('/items/:id/transfer', asyncHandler(async (req, res) => {
  const result = await warehouseService.transferOrderItem(req.params.id, req.body.target_order_id);
  res.json(result);
}));

router.delete('/items/:id', asyncHandler(async (req, res) => {
  const result = await warehouseService.deleteOrderItem(req.params.id);
  res.json(result);
}));

router.post('/next-day', asyncHandler(async (req, res) => {
  const result = await warehouseService.advanceNextDay();
  res.json(result);
}));

module.exports = router;
