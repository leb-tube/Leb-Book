require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const axios = require('axios');
const FormData = require('form-data');

const app = express();
const upload = multer();
app.use(cors());

// مسار الرفع الموحد إلى Cloudinary (يدعم الصور والفيديوهات)
app.post('/upload', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم إرسال أي ملف' });
    }

    const form = new FormData();
    form.append('file', req.file.buffer, { filename: req.file.originalname });
    form.append('upload_preset', process.env.CLOUDINARY_UPLOAD_PRESET);

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    
    // الرابط الصحيح لـ Cloudinary API للرفع
    const response = await axios.post(
      `https://cloudinary.com{cloudName}/auto/upload`,
      form,
      { headers: form.getHeaders() }
    );

    res.json({ url: response.data.secure_url });
  } catch (error) {
    console.error('Cloudinary Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'فشل الرفع إلى Cloudinary' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
