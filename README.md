# Vidplus.to Scraper

A Node.js scraper for vidplus.to with multi-language server support and automatic ad blocking.

## Features

- ✅ Supports 30+ servers across multiple languages
- ✅ Automatic .mp4 ad blocking 
- ✅ M3U8 stream extraction
- ✅ Movie and TV show endpoints
- ✅ Language-specific server selection
- ✅ Dockerfile for reliable deployment

## Supported Servers & Languages

### English Servers
Cine, Wink, Minecloud, Viet, Crown, Orion, Beta, Nexon, Gork, Vox, Joker, Soda, Monk, Fox, Leo, 4K, Adam, Sun

### Hindi Servers  
Maxi, Hindi, Indus

### Bengali Servers
Delta, Ben

### Tamil Servers
Pearl, Tamil

### Telugu Servers
Ruby

### Other Languages
- Mal (Malayalam)
- Kan (Kannada) 
- Lava (French)

## API Endpoints

### Movies
```
GET /movie/{tmdbId}/{server}
```
Example: `/movie/533535/Cine`

### TV Shows
```
GET /tv/{tmdbId}/{season}/{episode}/{server}
```
Example: `/tv/66732/1/1/Hindi`

### All Servers
```
GET /movie/{tmdbId}/all
GET /tv/{tmdbId}/{season}/{episode}/all
```

### Server List
```
GET /servers
```

## Response Format

```json
{
  "type": "movie",
  "id": "533535",
  "server": "Cine",
  "language": "english",
  "m3u8": "https://example.com/stream.m3u8"
}
```

## Installation

```bash
npm install
npm start
```

## Docker Deployment

```bash
docker build -t vidplus-scraper .
docker run -p 3003:8000 vidplus-scraper
```

## How It Works

1. Navigates to vidplus.to embed pages
2. **Blocks all .mp4 requests** to prevent ads
3. Captures m3u8 streaming URLs 
4. Returns clean streaming links

## License

MIT
