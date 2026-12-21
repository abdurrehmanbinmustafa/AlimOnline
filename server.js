const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// Test route
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK' });
});

app.listen(5000, '0.0.0.0', () => {
  console.log('Server running on port 5000');
});