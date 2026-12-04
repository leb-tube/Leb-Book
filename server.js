const express = require('express');
const cors = require('cors');
const multer = require('multer');
const axios = require('axios');
const FormData = require('form-data');

const app = express();
const upload = multer();
app.use(cors());

// 1. مسار رفع الصور إلى ImgBB
app.post('/upload', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم إرسال أي صورة' });
    }

    const form = new FormData();
    form.append('image', req.file.buffer.toString('base64'));

    // تصحيح الرابط الرسمي لـ ImgBB API
    const response = await axios.post(
      `https://imgbb.com{process.env.IMGBB_API_KEY}`,
      form,
      { headers: form.getHeaders() }
    );

    res.json({ url: response.data.data.url });
  } catch (error) {
    console.error('ImgBB Error:', error.response?.data || error.message);
    res.status(500).json({ error: 'فشل رفع الصورة إلى ImgBB' });
  }
});

// 2. مسار رفع الصور أو الفيديوهات إلى Cloudinary
app.post('/upload-cloudinary', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم إرسال أي ملف' });
    }

    const form = new FormData();
    form.append('file', req.file.buffer, { filename: req.file.originalname });
    form.append('upload_preset', process.env.CLOUDINARY_UPLOAD_PRESET);

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    // تصحيح الرابط الرسمي لـ Cloudinary API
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
