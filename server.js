const express = require('express');
const path = require('path');
const { migrate } = require('./db/migrate');
const apiRouter = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', apiRouter);

app.use((err, req, res, next) => {
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Внутренняя ошибка сервера.'
  });
});

migrate()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Сервер склада запущен: http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Ошибка при запуске сервера:', err);
    process.exit(1);
  });
