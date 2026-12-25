require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const axios = require('axios');
const FormData = require('form-data');

const app = express();
const upload = multer({
  limits: { fileSize: 50 * 1024 * 1024 } // 50 MB
});
app.use(cors({
  origin: [
    'https://leb-tube.github.io',
    'http://localhost:3000'
  ]
}));

app.post('/upload', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم إرسال أي ملف' });
    }
const allowed = ['image/jpeg', 'image/png', 'image/gif', 'video/mp4', 'video/webm'];
if (!allowed.includes(req.file.mimetype)) {
  return res.status(400).json({ error: 'نوع الملف غير مسموح' });
}
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET;

    if (!cloudName || !uploadPreset) {
      return res.status(500).json({
        error: 'إعدادات Cloudinary ناقصة (CLOUDINARY_CLOUD_NAME / CLOUDINARY_UPLOAD_PRESET)'
      });
    }

    const form = new FormData();
    form.append('file', req.file.buffer, { filename: req.file.originalname });
    form.append('upload_preset', uploadPreset);

    // ✅ الرابط الصحيح
    const response = await axios.post(
      `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
      form,
      { headers: form.getHeaders() }
    );

    res.json({ url: response.data.secure_url });
  } catch (error) {
    console.error('Cloudinary Error:', error.response?.data || error.message);
    res.status(500).json({
      error: 'فشل الرفع إلى Cloudinary',
      details: error.response?.data || error.message
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
