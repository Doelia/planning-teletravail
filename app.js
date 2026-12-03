const express = require('express')
const app = express()
const http = require('http');
const server = http.createServer(app);

const { Server } = require("socket.io");
const io = new Server(server);
const fs = require('fs')

app.use(express.static('public'));

const USERNAMES = process.env.USERNAMES.split(',');
const PORT = process.env.PORT || 3000;

const STATUS_LABELS = ['Unknown', 'OnSite', 'Remote', 'Absent'];

app.get('/api/current-week', (req, res) => {
    const monday = getLastMonday(new Date());
    const weekID = monday.getFullYear() + '_' + getWeek(monday);

    const calendar = getCalendar(weekID);
    const labelledCalendar = {};
    Object.keys(calendar).forEach(name => {
        labelledCalendar[name] = calendar[name].map((v, i) => ({
            date: addDay(monday, Math.floor(i / 2)).toISOString().slice(0, 10),
            period: i % 2 === 0 ? 'am' : 'pm',
            status: STATUS_LABELS[v],
        }));
    });

    res.json({
        weekID: weekID,
        calendar: labelledCalendar,
    });
});

io.on('connection', (socket) => {

    socket.on('GET', weekID => {
        socket.emit('DATA', {
            weekID: weekID,
            calendar: getCalendar(weekID)
        });
    })

    socket.on('UPDATE', json => {
        updateCalendar(json.weekID, json.calendar);
        io.local.emit('DATA', {
            weekID: json.weekID,
            calendar: getCalendar(json.weekID)
        });
    });
});

server.listen(PORT, () => {
    console.log(`Planning teletravail app listening at port ${PORT}`)
    console.log('Usernames loaded', USERNAMES)
});

function getWeek(date) {
    const onejan = new Date(date.getFullYear(), 0, 1);
    return Math.ceil((((new Date(date.getFullYear(), date.getMonth(), date.getDate()) - onejan) / 86400000) + onejan.getDay() + 1) / 7);
}

function getLastMonday(date) {
    const monday = new Date(date.valueOf());
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    return monday;
}

function addDay(date, i) {
    const result = new Date(date.valueOf());
    result.setDate(result.getDate() + i);
    return result;
}

function getCalendar(namefile) {
    let storage = {}
    try {
        storage = JSON.parse(fs.readFileSync('var/' + namefile + '.json', 'utf8'));
    } catch (e) {}

    const calendar = {};
    USERNAMES.forEach(name => {
        calendar[name] = storage[name] || [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    })
    return calendar;
}

function updateCalendar(weekID, content) {
    fs.writeFileSync('var/' + weekID + '.json', JSON.stringify(content));
}
