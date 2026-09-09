const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const iconsDir = path.join(__dirname, '..', 'icons');

// Ensure icons directory exists
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

// Create Shelvo B Original icon SVG
function createIconSVG(size, radius) {
  const isSmall = size <= 32;
  const bgInset = isSmall ? size * 0.06 : size * 0.08;
  const bgSize = size - bgInset * 2;
  const bgRadius = isSmall ? radius * 0.72 : radius * 0.82;
  const barLeft = isSmall ? size * 0.18 : size * 0.24;
  const topBarWidth = isSmall ? size * 0.64 : size * 0.52;
  const middleBarWidth = isSmall ? size * 0.5 : size * 0.4;
  const barHeight = isSmall ? Math.max(2.4, size * 0.16) : size * 0.12;
  const barRadius = barHeight / 2;
  const firstBarY = isSmall ? size * 0.22 : size * 0.27;
  const gap = isSmall ? size * 0.2 : size * 0.15;
  const bgFill = isSmall ? '#EFF6FF' : '#F8FAFC';
  const bottomFill = isSmall ? '#60A5FA' : '#93C5FD';

  return `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" fill="#FFFFFF"/>
      <rect x="${bgInset}" y="${bgInset}" width="${bgSize}" height="${bgSize}" rx="${bgRadius}" fill="${bgFill}"/>
      <rect x="${barLeft}" y="${firstBarY}" width="${topBarWidth}" height="${barHeight}" rx="${barRadius}" fill="#0F172A"/>
      <rect x="${barLeft}" y="${firstBarY + gap}" width="${middleBarWidth}" height="${barHeight}" rx="${barRadius}" fill="#334155"/>
      <rect x="${barLeft}" y="${firstBarY + gap * 2}" width="${topBarWidth}" height="${barHeight}" rx="${barRadius}" fill="${bottomFill}"/>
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

  console.log('\n✅ All icons generated successfully!');
}

generateIcons().catch(err => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
