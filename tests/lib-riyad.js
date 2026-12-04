/* The shipped Riyad data, decoded exactly the way the app decodes it: the file is one deflate stream
   ({"v":3,"enc":"dfl","d":"<base64>"}), and each hadith is an array in the order the file's own "f" header names.
   js/inflate.js and js/data-pack.js are the app's own files, so a break in either shows up in these tests. */
var fs = require("fs"), path = require("path");
global.window = global;
require("../app/js/inflate.js");
require("../app/js/data-pack.js");
var dir = path.join(__dirname, "..", "app", "data", "riyad");
module.exports = {
    riyad: global.APL.packData.riyad(JSON.parse(fs.readFileSync(path.join(dir, "riyad.json"), "utf8"))),
    widget: JSON.parse(fs.readFileSync(path.join(dir, "widget.json"), "utf8"))
};
