/* v8.9.142: a city's coordinate is what decides its prayer minute, so the three
   cities people notice are pinned to the coordinate of the city's Wikipedia
   infobox. Mecca sat 5 km south-east of the Haram, which put Maghrib and Isha a
   minute late for everyone in Mecca; Alexandria sat 2.5 km from the article's
   point, which is a whole minute of Fajr in winter. */
var fs = require("fs"), path = require("path"), assert = require("assert");
var src = fs.readFileSync(path.join(__dirname, "..", "app", "js", "cities.js"), "utf8");
var re = /\["([a-z0-9]+)",\s*"([^"]*)",\s*"([^"]*)",\s*(-?[\d.]+),\s*(-?[\d.]+)/g, m, C = {};
while ((m = re.exec(src))) C[m[1]] = { lat: +m[4], lon: +m[5] };
function km(a, b, c, d) {
    var R = 6371.0088, p1 = a * Math.PI / 180, p2 = c * Math.PI / 180;
    var dp = p2 - p1, dl = (d - b) * Math.PI / 180;
    var h = Math.pow(Math.sin(dp / 2), 2) + Math.cos(p1) * Math.cos(p2) * Math.pow(Math.sin(dl / 2), 2);
    return 2 * R * Math.asin(Math.sqrt(h));
}
[["makkah", 21.4225, 39.8262, "the Kaaba"],
 ["cairo", 30.0444, 31.2357, "Cairo"],
 ["alexandria", 31.1975, 29.8925, "Alexandria"]].forEach(function (r) {
    assert.ok(C[r[0]], "missing city " + r[0]);
    var d = km(C[r[0]].lat, C[r[0]].lon, r[1], r[2]);
    assert.ok(d < 1, r[0] + " is " + d.toFixed(2) + " km from " + r[3] + ", must be under 1 km");
});
Object.keys(C).forEach(function (k) {
    assert.ok(Math.abs(C[k].lat) <= 90 && Math.abs(C[k].lon) <= 180, "bad coordinate for " + k);
});
assert.ok(Object.keys(C).length > 100, "city table shrank: " + Object.keys(C).length);
console.log("city-coords: ok (" + Object.keys(C).length + " cities)");
