const app = require('./api');

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Lazuli backend & web app running at http://localhost:${PORT}`);
});
