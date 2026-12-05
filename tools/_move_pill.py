import io
p = 'app/js/controlcenter.js'
s = io.open(p, encoding='utf-8').read()

# 1. lift the Adaptive Picture pill out (it currently follows Audio)
start = '            { cls: "pill", icon: "eye", title: APL.t("Adaptive Picture"), tint: "#0a84ff",'
i = s.index(start)
endmark = '              select: apToggle }'
j = s.index(endmark, i) + len(endmark)
block = s[i:j]
assert s[j:j + 2] == ',\n'
s = s[:i] + s[j + 2:]

# 2. Search goes back to the round tile it has always been
old_search = '''            { cls: "pill", icon: "search", title: APL.t("Search"), start: true,
              sub: function () { return APL.t("The whole search"); },
              select: function () { close(); if (APL.search) APL.search.open(); } },'''
new_search = '''            { cls: "round", icon: "search", title: APL.t("Search"), start: true,
              select: function () { close(); if (APL.search) APL.search.open(); } }'''
assert old_search in s
s = s.replace(old_search, new_search, 1)

# 3. the pill pairs with Settings, so every row stays full
gear = '''            { cls: "pill", icon: "gear", title: APL.t("Settings"), sub: function () { return APL.t("All settings"); },
              select: openSettings() },
'''
assert gear in s
k = s.index(gear) + len(gear)
s = s[:k] + block + ',\n' + s[k:]

io.open(p, 'w', encoding='utf-8').write(s)
print('Adaptive Picture pill now pairs with Settings; Search is the round tile again')
