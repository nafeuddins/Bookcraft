# 📚 BOOKCRAFT – Image to PDF Book Creator

**Turn your images into beautifully formatted, professional PDF books.**

BOOKCRAFT is a web-based book creation and PDF publishing application that helps users transform images into organized, professionally formatted books. Upload your images, arrange your pages, customize layouts, configure print settings, and export your finished book as a PDF.

Whether you're creating children's books, coloring books, educational workbooks, photo books, catalogs, or digital publications, BOOKCRAFT provides tools to simplify the entire process.

---

## ✨ Features

### 📤 Image Management
- Upload multiple images simultaneously.
- Supports PNG, JPG, JPEG, WebP, and TIFF formats.
- Upload up to 40 images per request.
- Supports individual image files up to 60 MB.
- Automatically generates optimized thumbnails and previews.
- Preserves original uploaded images for PDF generation.
- Automatically handles EXIF image orientation.

### 📖 Book Creation & Page Management
- Organize images into book pages.
- Customize individual page layouts.
- Configure page orientation.
- Control image positioning and scaling.
- Preview individual pages before exporting.
- Generate individual page previews as PNG images.

### 📐 Page & Layout Customization
- Configure page dimensions and orientation.
- Customize image fitting and placement.
- Set margins and safe areas.
- Configure bleed and gutter settings.
- Add page backgrounds.
- Customize individual page settings.

### 🎨 Background Customization
- White background.
- Black background.
- Transparent background.
- Custom color backgrounds.
- Image-based backgrounds.

### 🔢 Page Numbering
- Configure page numbering.
- Customize numbering position.
- Adjust font size and color.
- Control page numbering through project settings.

### 🖨️ Professional PDF Export
- Standard PDF export.
- High-quality PDF export.
- Print-ready PDF export.
- Compressed PDF export.
- PDF/A export option.
- PDF metadata support.
- Optional password protection.
- Printing and copying permission controls.
- Crop marks and registration marks.
- Bleed support for professional printing.

### ⚙️ Image Processing
- Powered by Sharp for image processing.
- Batch image resizing.
- Automatic image orientation.
- Image optimization for previews.
- Configurable image quality and compression.
- PNG and JPEG image embedding.

### 🤖 AI Integration
- Google Gemini API integration through `@google/genai`.
- Environment-based API key configuration.

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| React 19 | Frontend application |
| TypeScript | Type-safe development |
| Vite 8 | Frontend development and build |
| Tailwind CSS 4 | Styling |
| Express.js | Backend server |
| Bun | Package management and development runtime |
| PDFKit | PDF document generation |
| Sharp | Image processing and optimization |
| Multer | Image uploads |
| Google Gemini API | AI integration |
| Lucide React | Icons |
| Motion | Animations |

---

## 🚀 Getting Started

Follow these instructions to run BOOKCRAFT locally.

### Prerequisites

Install the following:

- Node.js 22 LTS or a compatible newer version.
- Bun.
- Git.

Check your installed versions:

```bash
node -v
bun -v
git --version
```

### 1. Clone the Repository

```bash
git clone https://github.com/nafeuddins/Bookcraft.git
```

Navigate into the project:

```bash
cd Bookcraft
```

### 2. Install Dependencies

```bash
bun install
```

### 3. Configure Environment Variables

Create your environment file:

```bash
cp .env.example .env
```

Open `.env`:

```bash
nano .env
```

Configure the variables:

```env
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
APP_URL=http://localhost:3000
```

**Environment Variables**

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Google Gemini API key for AI-related functionality |
| `APP_URL` | Application URL |

Get a Gemini API key from Google AI Studio:

https://aistudio.google.com/apikey

Keep your API keys private. Never commit your `.env` file to GitHub.

### 4. Start the Development Server

```bash
bun run dev
```

Open your browser:

```text
http://localhost:3000
```

BOOKCRAFT should now be running locally.

---

## 🏗️ Available Commands

| Command | Description |
|---|---|
| `bun install` | Install project dependencies |
| `bun run dev` | Start the development server |
| `bun run build` | Build the frontend for production |
| `bun run preview` | Preview the Vite production build |
| `bun run lint` | Run TypeScript checks |
| `bun run clean` | Remove generated build files |

---

## 📂 Project Structure

```text
Bookcraft/
│
├── src/
│   ├── components/       # Application UI components
│   ├── types/            # TypeScript type definitions
│   ├── utils/            # Utility functions
│   └── ...               # Other application modules
│
├── .env.example          # Environment configuration template
├── .gitignore
├── bun.lock              # Bun dependency lockfile
├── index.html            # Application HTML entry
├── metadata.json         # Application metadata
├── package.json          # Dependencies and scripts
├── server.ts             # Express backend and PDF engine
├── tsconfig.json         # TypeScript configuration
└── vite.config.ts        # Vite configuration
```

---

## 🖼️ Supported Image Formats

BOOKCRAFT supports:

| Format | Extension |
|---|---|
| PNG | `.png` |
| JPEG | `.jpg`, `.jpeg` |
| WebP | `.webp` |
| TIFF | `.tif`, `.tiff` |

Maximum upload limits:

- Maximum 40 images per upload request.
- Maximum 60 MB per image.

---

## 📄 PDF Publishing

BOOKCRAFT uses PDFKit to generate PDF documents.

The application supports configurable:

- Page dimensions.
- Page orientation.
- Image placement.
- Page backgrounds.
- Margins and gutters.
- Bleed settings.
- Crop and registration marks.
- Image quality and compression.
- Document metadata.
- PDF security settings.

**Note:** The final print quality depends on the original image resolution. Increasing the export DPI does not create additional image detail.

---

## 🔐 Security & File Handling

- Uploaded images are processed through the backend.
- Temporary image assets are stored in the server's temporary directory.
- Uploaded files are validated by file format.
- Image identifiers are validated before accessing stored assets.
- Temporary uploaded image directories are periodically cleaned up.
- API keys should be stored in environment variables.

Temporary uploads are automatically eligible for cleanup after approximately three hours.

---

## 🧑‍💻 Development

To contribute or customize BOOKCRAFT:

1. Fork this repository.
2. Clone your fork.
3. Install dependencies using `bun install`.
4. Configure your environment variables.
5. Start the development server using `bun run dev`.
6. Make your changes.
7. Run TypeScript checks using `bun run lint`.
8. Submit a pull request.

---

## 🗺️ Future Improvements

Potential enhancements for future releases:

- EPUB export.
- Editable text and typography on book pages.
- Drag-and-drop page reordering.
- More advanced book templates.
- Saved book projects and project recovery.
- Cloud storage and synchronization.
- Direct publishing integrations.
- Advanced print-production validation.
- Multi-book project management.

---

## 🤝 Contributing

Contributions, suggestions, feature requests, and bug reports are welcome.

If you find a bug or have an idea for improving BOOKCRAFT, please open an issue in the GitHub repository.

Repository:

https://github.com/nafeuddins/Bookcraft

---

## 📜 License

No license file is currently specified in the repository.

Please add an appropriate `LICENSE` file before distributing the project under an open-source license.

---

## 👨‍💻 Author

**nafeuddins**

GitHub: https://github.com/nafeuddins

Project: [BOOKCRAFT – Image to PDF Book Creator](https://github.com/nafeuddins/Bookcraft)

---

<p align="center">
  <strong>📚 BOOKCRAFT</strong><br>
  Create. Customize. Publish.
</p>
