#!/usr/bin/env node
/**
 * Generates static PNG favicon files for Safari compatibility
 * Run: node generate-favicons.js
 */

const fs = require('fs');
const path = require('path');

// Try to use canvas package if available, otherwise create placeholder
try {
  const { createCanvas } = require('canvas');
  
  function drawIcon(size) {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    
    // Background rounded rect with gradient
    const radius = Math.round(size * 0.22);
    ctx.fillStyle = '#4a90e2';
    roundRect(ctx, 0, 0, size, size, radius);
    ctx.fill();
    
    // Add some gradient effect manually
    const gradient = ctx.createLinearGradient(0, 0, size, size);
    gradient.addColorStop(0, '#4a90e2');
    gradient.addColorStop(1, '#8b5cf6');
    ctx.fillStyle = gradient;
    roundRect(ctx, 0, 0, size, size, radius);
    ctx.fill();
    
    // Text "ET"
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(size * 0.44)}px Arial, sans-serif`;
    ctx.fillText('ET', size / 2, size / 2 + Math.round(size * 0.02));
    
    return canvas.toBuffer('image/png');
  }
  
  function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
  
  // Generate favicons
  const sizes = [16, 32, 48];
  const publicDir = path.join(__dirname, 'public');
  
  sizes.forEach(size => {
    const buffer = drawIcon(size);
    const filename = `favicon-${size}x${size}.png`;
    fs.writeFileSync(path.join(publicDir, filename), buffer);
    console.log(`✓ Generated ${filename}`);
  });
  
  // Also generate favicon.ico using 32px version
  const favicon32 = drawIcon(32);
  fs.writeFileSync(path.join(publicDir, 'favicon.ico'), favicon32);
  console.log('✓ Generated favicon.ico');
  
} catch (error) {
  console.log('Canvas package not available, creating simple fallback...');
  
  // Create a simple SVG to PNG converter or use existing favicon.svg
  const publicDir = path.join(__dirname, 'public');
  
  // Create a simple HTML file that can generate the icons in browser
  const htmlGenerator = `
<!DOCTYPE html>
<html>
<head><title>Favicon Generator</title></head>
<body>
<canvas id="canvas" width="32" height="32"></canvas>
<script>
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

function drawIcon(size) {
  canvas.width = canvas.height = size;
  const radius = Math.round(size * 0.22);
  
  // Background
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, '#4a90e2');
  gradient.addColorStop(1, '#8b5cf6');
  ctx.fillStyle = gradient;
  
  ctx.beginPath();
  ctx.roundRect(0, 0, size, size, radius);
  ctx.fill();
  
  // Text
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = \`bold \${Math.round(size * 0.44)}px Arial, sans-serif\`;
  ctx.fillText('ET', size / 2, size / 2);
  
  return canvas.toDataURL('image/png');
}

// Generate and download
[16, 32, 48].forEach(size => {
  const dataUrl = drawIcon(size);
  const a = document.createElement('a');
  a.download = \`favicon-\${size}x\${size}.png\`;
  a.href = dataUrl;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
});
</script>
</body>
</html>
  `;
  
  fs.writeFileSync(path.join(publicDir, 'generate-favicons.html'), htmlGenerator);
  console.log('✓ Created generate-favicons.html - open in browser to generate PNG favicons');
  console.log('  Then move the downloaded files to the public directory');
}