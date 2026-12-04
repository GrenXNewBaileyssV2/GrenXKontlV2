import fs from 'node:fs'

const packageJson = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const range = packageJson.engines?.node

if (range) {
  const match = range.match(/^>=\s*(\d+)/)
  if (match) {
    const minMajor = Number(match[1])
    const nodeMajor = Number(process.versions.node.split('.')[0])
    
    if (nodeMajor < minMajor) {
      console.error(
        `\n❌ This package requires Node.js >=${minMajor}.\n` +
        `   You are using Node.js ${process.versions.node}.\n` +
        `   Please use a supported Node.js release.\n`
      )
      process.exit(1)
    }
  }
}
