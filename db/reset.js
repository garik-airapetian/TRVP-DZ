const fs = require('fs');
const { DB_PATH, closeDb } = require('./connection');
const { seed } = require('./seed');

async function reset() {
  await closeDb();
  if (fs.existsSync(DB_PATH)) {
    fs.unlinkSync(DB_PATH);
    console.log('Старый файл базы данных удалён.');
  }
}

if (require.main === module) {
  reset()
    .then(() => {
      const { seed: runSeed } = require('./seed');
      return runSeed();
    })
    .then(async () => {
      const { closeDb: closeNewDb } = require('./connection');
      console.log('База данных успешно пересоздана и заполнена заново.');
      await closeNewDb();
    })
    .catch((err) => {
      console.error('Ошибка при сбросе БД:', err);
      process.exit(1);
    });
}
