const DB_NAME = 'RadiantScheduleDB';
const DB_VERSION = 1;

class ScheduleDB {
    constructor() {
        this.db = null;
    }

    init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onerror = (event) => {
                console.error("IndexedDB error:", event.target.error);
                reject(event.target.error);
            };

            request.onsuccess = (event) => {
                this.db = event.target.result;
                resolve(this.db);
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;

                // Store user configurations
                if (!db.objectStoreNames.contains('settings')) {
                    db.createObjectStore('settings', { keyPath: 'key' });
                }

                // Store uploaded dataset tables
                if (!db.objectStoreNames.contains('datasets')) {
                    db.createObjectStore('datasets', { keyPath: 'key' });
                }

                // Store generated schedules
                if (!db.objectStoreNames.contains('schedules')) {
                    db.createObjectStore('schedules', { keyPath: 'id', autoIncrement: true });
                }
            };
        });
    }

    // Save configuration settings
    saveSettings(settings) {
        return this.putItem('settings', { key: 'active_config', value: settings });
    }

    // Load configuration settings
    loadSettings() {
        return this.getItem('settings', 'active_config').then(res => res ? res.value : null);
    }

    // Save validation-cleared excel dataset
    saveDataset(dataset) {
        return this.putItem('datasets', { key: 'active_dataset', value: dataset });
    }

    // Load validation-cleared excel dataset
    loadDataset() {
        return this.getItem('datasets', 'active_dataset').then(res => res ? res.value : null);
    }

    // Clear all datasets and settings (Reset)
    clearDatabase() {
        return Promise.all([
            this.clearStore('settings'),
            this.clearStore('datasets'),
            this.clearStore('schedules')
        ]);
    }

    // Generic helpers
    putItem(storeName, item) {
        return new Promise((resolve, reject) => {
            if (!this.db) return reject("Database not initialized");
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.put(item);

            request.onsuccess = () => resolve(true);
            request.onerror = (e) => reject(e.target.error);
        });
    }

    getItem(storeName, key) {
        return new Promise((resolve, reject) => {
            if (!this.db) return reject("Database not initialized");
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.get(key);

            request.onsuccess = () => resolve(request.result);
            request.onerror = (e) => reject(e.target.error);
        });
    }

    clearStore(storeName) {
        return new Promise((resolve, reject) => {
            if (!this.db) return reject("Database not initialized");
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.clear();

            request.onsuccess = () => resolve(true);
            request.onerror = (e) => reject(e.target.error);
        });
    }
}

// Export single instance
const dbService = new ScheduleDB();
window.dbService = dbService;
