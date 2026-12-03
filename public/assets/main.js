const STATUSES = [
    { value: 1, label: 'Bureau' },
    { value: 2, label: 'Remote' },
    { value: 3, label: 'Absent' },
    { value: 0, label: 'Effacer' },
];

const CELL_LABELS = ['', 'Bureau', 'Remote', 'Absent'];
const ARIA_LABELS = ['non renseigné', 'au bureau', 'en remote', 'absent'];

function getWeek(date) {
    const onejan = new Date(date.getFullYear(), 0, 1);
    return Math.ceil((((new Date(date.getFullYear(), date.getMonth(), date.getDate()) - onejan) / 86400000) + onejan.getDay() + 1) / 7);
}

function getLastMonday(date) {
    const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    return monday;
}

function addDay(date, i) {
    const result = new Date(date.valueOf());
    result.setDate(result.getDate() + i);
    return result;
}

function isoDate(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}

function weekIdOf(monday) {
    return monday.getFullYear() + '_' + getWeek(monday);
}

function defaultDayIndex(date) {
    return Math.min((date.getDay() + 6) % 7, 4);
}

function readStorage(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value === null ? fallback : JSON.parse(value);
    } catch (e) {
        return fallback;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
}

const socket = io();
const mobileQuery = window.matchMedia('(max-width: 760px)');
const initialBrush = readStorage('brush', 1);
const initialTheme = readStorage('theme', 'auto');
const THEMES = ['auto', 'light', 'dark'];
const THEME_TITLES = { auto: 'Thème : automatique', light: 'Thème : clair', dark: 'Thème : sombre' };

const app = new Vue({
    el: '#app',
    data: {
        calendar: {},
        loaded: false,
        loading: false,
        connected: false,
        now: new Date(),
        monday: getLastMonday(new Date()),
        selectedDay: defaultDayIndex(new Date()),
        brush: [0, 1, 2, 3].includes(initialBrush) ? initialBrush : 1,
        isMobile: mobileQuery.matches,
        theme: THEMES.includes(initialTheme) ? initialTheme : 'auto',
        statuses: STATUSES,
        dirty: false,
    },
    computed: {
        weekID() {
            return weekIdOf(this.monday);
        },
        weekNumber() {
            return getWeek(this.monday);
        },
        todayIso() {
            return isoDate(this.now);
        },
        days() {
            return [0, 1, 2, 3, 4].map(i => {
                const date = addDay(this.monday, i);
                return {
                    index: i,
                    date: date,
                    iso: isoDate(date),
                    name: date.toLocaleDateString('fr-FR', { weekday: 'long' }),
                    shortName: date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
                    label: date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
                    dayNum: date.getDate(),
                    isToday: isoDate(date) === this.todayIso,
                };
            });
        },
        weekRange() {
            const first = this.days[0].date;
            const last = this.days[4].date;
            const end = last.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
            if (first.getMonth() === last.getMonth()) {
                return first.getDate() + ' – ' + end;
            }
            return first.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + ' – ' + end;
        },
        isCurrentWeek() {
            return this.weekID === weekIdOf(getLastMonday(this.now));
        },
        themeTitle() {
            return THEME_TITLES[this.theme];
        },
        names() {
            return Object.keys(this.calendar);
        },
    },
    methods: {
        statusLabel(v) {
            return CELL_LABELS[v] || '';
        },
        cellAria(name, k, v) {
            const day = this.days[k >> 1];
            return name + ', ' + day.name + ' ' + (k % 2 === 0 ? 'matin' : 'après-midi') + ' : ' + ARIA_LABELS[v];
        },
        onsiteCount(k) {
            return this.names.filter(name => this.calendar[name][k] === 1).length;
        },
        dayOnsite(i) {
            return this.names.filter(name => this.calendar[name][i * 2] === 1 || this.calendar[name][i * 2 + 1] === 1).length;
        },
        targetFor(name, k) {
            return this.calendar[name][k] === this.brush ? 0 : this.brush;
        },
        setCell(name, k, value) {
            if (this.calendar[name][k] !== value) {
                this.$set(this.calendar[name], k, value);
                this.dirty = true;
            }
        },
        commit() {
            if (!this.dirty) {
                return;
            }
            this.dirty = false;
            socket.emit('UPDATE', {
                weekID: this.weekID,
                calendar: this.calendar,
            });
        },
        onCellClick(name, k) {
            this.setCell(name, k, this.targetFor(name, k));
            this.commit();
        },
        onDesktopClick(name, k) {
            this.setCell(name, k, this.calendar[name][k] === 1 ? 2 : 1);
            this.commit();
        },
        onDesktopRightClick(name, k) {
            this.setCell(name, k, this.calendar[name][k] === 0 ? 3 : 0);
            this.commit();
        },
        cycleTheme() {
            this.theme = THEMES[(THEMES.indexOf(this.theme) + 1) % THEMES.length];
            writeStorage('theme', this.theme);
            if (this.theme === 'auto') {
                document.documentElement.removeAttribute('data-theme');
            } else {
                document.documentElement.setAttribute('data-theme', this.theme);
            }
        },
        selectBrush(value) {
            this.brush = value;
            writeStorage('brush', value);
        },
        moveWeek(n) {
            this.monday = addDay(this.monday, n * 7);
            this.load();
        },
        goToday() {
            this.now = new Date();
            this.monday = getLastMonday(this.now);
            this.selectedDay = defaultDayIndex(this.now);
            this.load();
        },
        load() {
            this.loading = true;
            socket.emit('GET', this.weekID);
        },
        onData(data) {
            if (data.weekID !== this.weekID) {
                return;
            }
            this.calendar = data.calendar;
            this.loaded = true;
            this.loading = false;
        },
    },
    mounted() {
        mobileQuery.addEventListener('change', e => { this.isMobile = e.matches; });
        setInterval(() => { this.now = new Date(); }, 60000);
    },
});

socket.on('connect', () => {
    app.connected = true;
    app.load();
});

socket.on('disconnect', () => {
    app.connected = false;
});

socket.on('DATA', data => app.onData(data));
