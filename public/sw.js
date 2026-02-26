// Yes Sir Service Worker
const CACHE_NAME = 'yes-sir-v1.3.2';
const OFFLINE_URL = '/offline.html';

// Resources to cache for offline functionality
const CACHE_URLS = [
    '/',
    '/index.html',
    '/student.html',
    '/styles.css',
    '/script.js',
    '/student.js',
    '/manifest.json',
    OFFLINE_URL,
    // External resources
    'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css',
    'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap',
    'https://cdn.jsdelivr.net/npm/chart.js'
];

// API endpoints to cache responses for offline viewing
const API_CACHE = [
    '/classes',
    '/analytics/dashboard',
    '/system/status'
];

self.addEventListener('install', (event) => {
    console.log('[SW] Install event');

    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('[SW] Caching app shell');
                return cache.addAll(CACHE_URLS);
            })
            .then(() => {
                console.log('[SW] Skip waiting on install');
                return self.skipWaiting();
            })
    );
});

self.addEventListener('activate', (event) => {
    console.log('[SW] Activate event');

    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheName !== CACHE_NAME) {
                        console.log('[SW] Deleting old cache:', cacheName);
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(() => {
            console.log('[SW] Claiming clients');
            return self.clients.claim();
        })
    );
});

self.addEventListener('fetch', (event) => {
    // Special-case: never intercept Socket.IO long-polling/websocket endpoints
    try {
        const url = new URL(event.request.url);
        if (url.pathname.startsWith('/socket.io/')) {
            event.respondWith(fetch(event.request));
            return;
        }
    } catch (_) { }

    // Handle different types of requests
    if (event.request.mode === 'navigate') {
        // Handle navigation requests
        event.respondWith(handleNavigate(event.request));
    } else if (isApiRequest(event.request)) {
        // Handle API requests with network-first strategy
        event.respondWith(handleApiRequest(event.request));
    } else {
        // Handle static resources with cache-first strategy
        event.respondWith(handleStaticResource(event.request));
    }
});

async function handleNavigate(request) {
    try {
        // Try network first for navigation
        const networkResponse = await fetch(request);
        return networkResponse;
    } catch (error) {
        console.log('[SW] Network failed for navigation, serving from cache');

        // Try to serve from cache
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
            return cachedResponse;
        }

        // Serve offline page as fallback
        return caches.match(OFFLINE_URL);
    }
}

async function handleApiRequest(request) {
    const cacheName = `${CACHE_NAME}-api`;

    try {
        // Network first for API requests
        const networkResponse = await fetch(request);

        if (networkResponse.ok) {
            // Cache successful API responses
            const cache = await caches.open(cacheName);
            cache.put(request, networkResponse.clone());
        }

        return networkResponse;
    } catch (error) {
        console.log('[SW] Network failed for API, serving from cache');

        // Try to serve from cache
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
            return cachedResponse;
        }

        // Return offline response for API requests
        return new Response(
            JSON.stringify({
                error: 'Offline - this data may be outdated',
                offline: true,
                timestamp: new Date().toISOString()
            }),
            {
                status: 503,
                statusText: 'Service Unavailable',
                headers: { 'Content-Type': 'application/json' }
            }
        );
    }
}

async function handleStaticResource(request) {
    // Cache first for static resources
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
        return cachedResponse;
    }

    try {
        const networkResponse = await fetch(request);

        if (networkResponse.ok) {
            // Cache successful responses
            const cache = await caches.open(CACHE_NAME);
            cache.put(request, networkResponse.clone());
        }

        return networkResponse;
    } catch (error) {
        console.log('[SW] Failed to fetch resource:', request.url);

        // Return a placeholder for failed resources
        if (request.url.includes('.css')) {
            return new Response('/* Offline - CSS unavailable */', {
                headers: { 'Content-Type': 'text/css' }
            });
        }

        if (request.url.includes('.js')) {
            return new Response('console.log("Offline - Script unavailable");', {
                headers: { 'Content-Type': 'application/javascript' }
            });
        }

        throw error;
    }
}

function isApiRequest(request) {
    const url = new URL(request.url);
    return url.pathname.startsWith('/api/') ||
        url.pathname.startsWith('/students/') ||
        url.pathname.startsWith('/classes') ||
        url.pathname.startsWith('/analytics/') ||
        url.pathname.startsWith('/admin/') ||
        url.pathname.startsWith('/notifications/') ||
        url.pathname.startsWith('/system/') ||
        url.pathname.startsWith('/profile/') ||
        url.pathname.startsWith('/university/') ||
        url.pathname.startsWith('/teacher/');
}

// Handle background sync
self.addEventListener('sync', (event) => {
    console.log('[SW] Background sync event:', event.tag);

    if (event.tag === 'attendance-sync') {
        event.waitUntil(syncAttendanceData());
    }

    if (event.tag === 'analytics-refresh') {
        event.waitUntil(refreshAnalyticsCache());
    }
});

async function syncAttendanceData() {
    try {
        // Sync any pending attendance data
        const pending = await getFromIndexedDB('pending-attendance');
        if (pending && pending.length > 0) {
            for (const data of pending) {
                try {
                    await fetch('/attendance/save', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(data)
                    });
                    await removeFromIndexedDB('pending-attendance', data.id);
                } catch (error) {
                    console.log('[SW] Failed to sync attendance data:', error);
                }
            }
        }
    } catch (error) {
        console.log('[SW] Sync attendance error:', error);
    }
}

async function refreshAnalyticsCache() {
    try {
        const cache = await caches.open(`${CACHE_NAME}-api`);

        for (const endpoint of API_CACHE) {
            try {
                const response = await fetch(endpoint);
                if (response.ok) {
                    await cache.put(endpoint, response);
                }
            } catch (error) {
                console.log(`[SW] Failed to refresh cache for ${endpoint}`);
            }
        }
    } catch (error) {
        console.log('[SW] Refresh analytics cache error:', error);
    }
}

// Handle push notifications
self.addEventListener('push', (event) => {
    console.log('[SW] Push event received');

    const options = {
        body: 'New attendance notification',
        icon: '/icons/icon-192x192.png',
        badge: '/icons/badge-72x72.png',
        vibrate: [100, 50, 100],
        data: {
            dateOfArrival: Date.now(),
            primaryKey: '1'
        },
        actions: [
            {
                action: 'view',
                title: 'View',
                icon: '/icons/action-view.png'
            },
            {
                action: 'close',
                title: 'Close',
                icon: '/icons/action-close.png'
            }
        ]
    };

    if (event.data) {
        const data = event.data.json();
        options.body = data.message || options.body;
        options.title = data.title || 'Yes Sir Notification';
    }

    event.waitUntil(
        self.registration.showNotification('Yes Sir', options)
    );
});

self.addEventListener('notificationclick', (event) => {
    console.log('[SW] Notification click received');

    event.notification.close();

    if (event.action === 'view') {
        event.waitUntil(
            clients.openWindow('/')
        );
    }
});

// Helper functions for IndexedDB (simplified)
async function getFromIndexedDB(storeName) {
    // In a full implementation, this would use IndexedDB
    // For now, return empty array
    return [];
}

async function removeFromIndexedDB(storeName, id) {
    // In a full implementation, this would remove from IndexedDB
    console.log(`[SW] Would remove ${id} from ${storeName}`);
}
