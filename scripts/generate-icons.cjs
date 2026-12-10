const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const iconsDir = path.join(__dirname, '..', 'icons');

// Ensure icons directory exists
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

// 瑞士平面 · Swiss Grid 图标：白色圆角底 + L 形黑框 + 红方格 + 45° 红三角
function createIconSVG(size, radius) {
  const scale = size / 32;
  return `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" fill="#FFFFFF"/>
      <g transform="scale(${scale})">
        <path d="M5 4H21V12H13V28H5V4Z" fill="#111827"/>
        <path d="M16 15H27V28L16 15Z" fill="#DC2626"/>
        <rect x="21" y="4" width="6" height="8" fill="#DC2626"/>
      </g>
    </svg>
  `;
}

async function generateIcons() {
  const sizes = [
    { size: 16, radius: 3 },
    { size: 32, radius: 7 },
    { size: 48, radius: 10 },
    { size: 128, radius: 24 }
  ];

  for (const { size, radius } of sizes) {
    const svg = createIconSVG(size, radius);
    const outputPath = path.join(iconsDir, `icon${size}.png`);
    
    await sharp(Buffer.from(svg))
      .png()
      .toFile(outputPath);
    
    console.log(`✓ Generated icon${size}.png`);
  }

  console.log('\nAll icons generated successfully!');
}

generateIcons().catch(err => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
