const express = require('express');
const cors = require('cors');
const multer = require('multer');
const axios = require('axios');
const FormData = require('form-data');

const app = express();
const upload = multer();
app.use(cors()); // للسماح لموقعك بالاتصال بالسيرفر

app.post('/upload', upload.single('image'), async (req, res) => {
  try {
    const form = new FormData();
    form.append('image', req.file.buffer.toString('base64'));

    // المفتاح يُسحب سراً من إعدادات Render ولا يظهر في الكود
    const response = await axios.post(
      `https://imgbb.com{process.env.IMGBB_API_KEY}`,
      form,
      { headers: form.getHeaders() }
    );

    // إرجاع رابط الصورة النهائي فقط للمتصفح
    res.json({ url: response.data.data.url });
  } catch (error) {
    res.status(500).json({ error: 'فشل رفع الصورة' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
