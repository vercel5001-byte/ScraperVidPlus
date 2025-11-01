const express = require('express');
const puppeteer = require('puppeteer');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3003;

app.use(cors());
app.use(express.json());

class VidplusScraper {
    constructor() {
        this.baseUrl = 'https://player.vidplus.to';
        this.servers = {
            // English servers
            'Cine': 'english',
            'Wink': 'english',
            'Minecloud': 'english',
            'Viet': 'english',
            'Crown': 'english',
            'Orion': 'english',
            'Beta': 'english',
            'Nexon': 'english',
            'Gork': 'english',
            'Vox': 'english',
            'Joker': 'english',
            'Soda': 'english',
            'Monk': 'english',
            'Fox': 'english',
            'Leo': 'english',
            '4K': 'english',
            'Adam': 'english',
            'Sun': 'english',
            // Hindi servers
            'Maxi': 'hindi',
            'Hindi': 'hindi',
            'Indus': 'hindi',
            // Bengali servers
            'Delta': 'bengali',
            'Ben': 'bengali',
            // Tamil servers
            'Pearl': 'tamil',
            'Tamil': 'tamil',
            // Telugu servers
            'Ruby': 'telugu',
            // Malayalam servers
            'Mal': 'malayalam',
            // Kannada servers
            'Kan': 'kannada',
            // French servers
            'Lava': 'french'
        };
    }

    async setupBrowser() {
        const isVisible = process.env.VISIBLE_BROWSER === 'true' || process.env.NODE_ENV === 'development';
        
        // Use system Chrome for Koyeb/Docker deployment
        const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium-browser';
        
        const browser = await puppeteer.launch({
            headless: isVisible ? false : 'new',
            devtools: isVisible,
            slowMo: isVisible ? 100 : 0,
            executablePath: executablePath,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--no-first-run',
                '--disable-web-security',
                '--disable-features=VizDisplayCompositor',
                '--disable-background-timer-throttling',
                '--disable-backgrounding-occluded-windows',
                '--disable-renderer-backgrounding',
                '--disable-extensions',
                '--disable-plugins',
                '--disable-images',
                ...(isVisible ? ['--start-maximized'] : ['--no-zygote', '--disable-gpu'])
            ],
            timeout: 60000,
            defaultViewport: isVisible ? null : { width: 1920, height: 1080 }
        });
        return browser;
    }

    async extractM3u8FromPage(tmdbId, contentType = 'movie', season = null, episode = null, server = 'Cine') {
        let browser = null;
        let page = null;
        
        try {
            browser = await this.setupBrowser();
            page = await browser.newPage();
            
            const isVisible = process.env.VISIBLE_BROWSER === 'true' || process.env.NODE_ENV === 'development';
            if (!isVisible) {
                await page.setViewport({ width: 1920, height: 1080 });
            }
            await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
            
            // Set up request interception - block .mp4 files to skip ads
            await page.setRequestInterception(true);
            
            let foundM3u8 = null;
            
            page.on('request', (request) => {
                const url = request.url();
                
                // Block .mp4 files to prevent ads from playing
                if (url.includes('.mp4')) {
                    console.log('Blocked MP4 ad:', url);
                    request.abort();
                    return;
                }
                
                // Allow all other requests
                request.continue();
            });
            
            page.on('response', async (response) => {
                const url = response.url();
                
                // Capture m3u8 URLs immediately when they appear
                if (url.includes('.m3u8') && !foundM3u8) {
                    const lowerUrl = url.toLowerCase();
                    // Skip ad-related m3u8s
                    if (!lowerUrl.includes('ad') && 
                        !lowerUrl.includes('advertisement') && 
                        !lowerUrl.includes('promo') &&
                        !lowerUrl.includes('banner')) {
                        foundM3u8 = url;
                        console.log('Found M3U8:', url);
                    }
                }
            });
            
            // Construct URL
            let url;
            if (contentType === 'movie') {
                url = `${this.baseUrl}/embed/movie/${tmdbId}?server=${server}`;
            } else {
                url = `${this.baseUrl}/embed/tv/${tmdbId}/${season}/${episode}?server=${server}`;
            }
            
            console.log(`Loading URL: ${url}`);
            
            // Navigate to page
            await page.goto(url, { 
                waitUntil: 'domcontentloaded',
                timeout: 60000 
            });

            // Inject monitoring script immediately
            await page.evaluate(() => {
                window.foundM3u8 = null;
                
                // Override XMLHttpRequest
                const originalXHROpen = XMLHttpRequest.prototype.open;
                XMLHttpRequest.prototype.open = function(method, url, async, user, password) {
                    if (url && url.includes('.m3u8') && !window.foundM3u8) {
                        const lowerUrl = url.toLowerCase();
                        if (!lowerUrl.includes('ad') && 
                            !lowerUrl.includes('advertisement') && 
                            !lowerUrl.includes('promo') &&
                            !lowerUrl.includes('banner')) {
                            window.foundM3u8 = url;
                            console.log('XHR M3U8:', url);
                        }
                    }
                    return originalXHROpen.apply(this, arguments);
                };
                
                // Override fetch
                const originalFetch = window.fetch;
                window.fetch = function(url, options) {
                    if (url && typeof url === 'string' && url.includes('.m3u8') && !window.foundM3u8) {
                        const lowerUrl = url.toLowerCase();
                        if (!lowerUrl.includes('ad') && 
                            !lowerUrl.includes('advertisement') && 
                            !lowerUrl.includes('promo') &&
                            !lowerUrl.includes('banner')) {
                            window.foundM3u8 = url;
                            console.log('Fetch M3U8:', url);
                        }
                    }
                    return originalFetch.apply(this, arguments);
                };
            });

            // Wait for m3u8 to be found or timeout after 30 seconds
            console.log('Waiting for m3u8 URL to appear...');
            
            let attempts = 0;
            const maxAttempts = 60; // 30 seconds (500ms * 60)
            
            while (!foundM3u8 && attempts < maxAttempts) {
                await page.waitForTimeout(500);
                
                // Check if page script found it
                if (!foundM3u8) {
                    const pageM3u8 = await page.evaluate(() => window.foundM3u8);
                    if (pageM3u8) {
                        foundM3u8 = pageM3u8;
                        console.log('Found M3U8 from page:', pageM3u8);
                        break;
                    }
                }
                
                attempts++;
            }

            if (foundM3u8) {
                console.log('Successfully captured M3U8:', foundM3u8);
                return foundM3u8;
            }

            console.log('No M3U8 found, trying fallback methods...');
            
            // Fallback: Check video elements and page source
            const videoSources = await page.evaluate(() => {
                const sources = [];
                const videos = document.querySelectorAll('video');
                videos.forEach(video => {
                    if (video.src && video.src.includes('.m3u8')) {
                        sources.push(video.src);
                    }
                    const sourceTags = video.querySelectorAll('source');
                    sourceTags.forEach(source => {
                        if (source.src && source.src.includes('.m3u8')) {
                            sources.push(source.src);
                        }
                    });
                });
                return sources;
            });

            if (videoSources.length > 0) {
                return videoSources[0];
            }

            // Final fallback: page source
            const pageContent = await page.content();
            const m3u8Regex = /https?:\/\/[^\s"'<>()]+\.m3u8[^\s"'<>()]*/g;
            const contentMatches = pageContent.match(m3u8Regex) || [];
            
            const filteredMatches = contentMatches.filter(url => {
                const lowerUrl = url.toLowerCase();
                return !lowerUrl.includes('ad') && 
                       !lowerUrl.includes('advertisement') && 
                       !lowerUrl.includes('promo') &&
                       !lowerUrl.includes('banner');
            });

            return filteredMatches.length > 0 ? filteredMatches[0] : null;

        } catch (error) {
            console.error('Error extracting m3u8:', error.message);
            return null;
        } finally {
            try {
                if (page && !page.isClosed()) {
                    await page.close();
                }
                if (browser) {
                    await browser.close();
                }
            } catch (closeError) {
                console.error('Error closing browser:', closeError.message);
            }
        }
    }

    async getMovieStream(tmdbId, server = 'Cine') {
        const m3u8Url = await this.extractM3u8FromPage(tmdbId, 'movie', null, null, server);
        
        return {
            type: 'movie',
            id: tmdbId.toString(),
            server: server,
            language: this.servers[server] || 'unknown',
            m3u8: m3u8Url || null,
            ...(m3u8Url ? {} : { error: 'Stream not found' })
        };
    }

    async getTvStream(tmdbId, season, episode, server = 'Cine') {
        const m3u8Url = await this.extractM3u8FromPage(tmdbId, 'tv', season, episode, server);
        
        return {
            type: 'tv',
            id: tmdbId.toString(),
            season: season.toString(),
            episode: episode.toString(),
            server: server,
            language: this.servers[server] || 'unknown',
            m3u8: m3u8Url || null,
            ...(m3u8Url ? {} : { error: 'Stream not found' })
        };
    }

    async getAllServerStreams(tmdbId, contentType = 'movie', season = null, episode = null) {
        const results = [];
        
        for (const [server, language] of Object.entries(this.servers)) {
            try {
                let result;
                if (contentType === 'movie') {
                    result = await this.getMovieStream(tmdbId, server);
                } else {
                    result = await this.getTvStream(tmdbId, season, episode, server);
                }
                results.push(result);
            } catch (error) {
                results.push({
                    type: contentType,
                    id: tmdbId.toString(),
                    ...(contentType === 'tv' ? { season: season.toString(), episode: episode.toString() } : {}),
                    server: server,
                    language: language,
                    error: error.message
                });
            }
        }
        
        return results;
    }
}

const scraper = new VidplusScraper();

// Routes
app.get('/', (req, res) => {
    res.json({
        message: 'Vidplus.to Scraper API',
        endpoints: {
            movie: '/movie/:tmdbId/:server',
            tv: '/tv/:tmdbId/:season/:episode/:server',
            movieAllServers: '/movie/:tmdbId/all',
            tvAllServers: '/tv/:tmdbId/:season/:episode/all',
            servers: '/servers'
        },
        note: 'Blocks .mp4 ads and extracts m3u8 streams'
    });
});

app.get('/servers', (req, res) => {
    res.json({
        servers: scraper.servers,
        total: Object.keys(scraper.servers).length
    });
});

app.get('/movie/:tmdbId/:server', async (req, res) => {
    try {
        const { tmdbId, server } = req.params;
        
        if (!scraper.servers[server]) {
            return res.status(400).json({
                error: `Invalid server. Available servers: ${Object.keys(scraper.servers).join(', ')}`
            });
        }
        
        const result = await scraper.getMovieStream(parseInt(tmdbId), server);
        res.json(result);
    } catch (error) {
        res.status(500).json({
            type: 'movie',
            id: req.params.tmdbId,
            server: req.params.server,
            error: error.message
        });
    }
});

app.get('/tv/:tmdbId/:season/:episode/:server', async (req, res) => {
    try {
        const { tmdbId, season, episode, server } = req.params;
        
        if (!scraper.servers[server]) {
            return res.status(400).json({
                error: `Invalid server. Available servers: ${Object.keys(scraper.servers).join(', ')}`
            });
        }
        
        const result = await scraper.getTvStream(
            parseInt(tmdbId), 
            parseInt(season), 
            parseInt(episode),
            server
        );
        res.json(result);
    } catch (error) {
        res.status(500).json({
            type: 'tv',
            id: req.params.tmdbId,
            season: req.params.season,
            episode: req.params.episode,
            server: req.params.server,
            error: error.message
        });
    }
});

app.get('/movie/:tmdbId/all', async (req, res) => {
    try {
        const { tmdbId } = req.params;
        const results = await scraper.getAllServerStreams(parseInt(tmdbId), 'movie');
        res.json({
            type: 'movie',
            id: tmdbId,
            servers: results
        });
    } catch (error) {
        res.status(500).json({
            type: 'movie',
            id: req.params.tmdbId,
            error: error.message
        });
    }
});

app.get('/tv/:tmdbId/:season/:episode/all', async (req, res) => {
    try {
        const { tmdbId, season, episode } = req.params;
        const results = await scraper.getAllServerStreams(
            parseInt(tmdbId), 
            'tv', 
            parseInt(season), 
            parseInt(episode)
        );
        res.json({
            type: 'tv',
            id: tmdbId,
            season: season,
            episode: episode,
            servers: results
        });
    } catch (error) {
        res.status(500).json({
            type: 'tv',
            id: req.params.tmdbId,
            season: req.params.season,
            episode: req.params.episode,
            error: error.message
        });
    }
});

app.get('/health', (req, res) => {
    res.json({ status: 'healthy' });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vidplus scraper running on port ${PORT}`);
});
