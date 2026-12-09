import subprocess

def run_curl(url):
    cmd = ['curl', '-s', '-A', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Mobile Safari/537.36', url]
    result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    return result.stdout

print("\n--- DDL ---")
d_index = run_curl("https://www.divinedaolibrary.com/novels")
import re
links = re.findall(r'href="(https://www.divinedaolibrary.com/[^"/]+-novel/)"', d_index)
if links:
    print("Found DDL novel:", links[0])
    dhtml = run_curl(links[0])
else:
    links = re.findall(r'href="(https://www.divinedaolibrary.com/[^"]+)"', d_index)
    novel_links = [l for l in links if 'novel' not in l and len(l.split('/')) > 4][:1]
    if novel_links:
        print("Found DDL novel (guess):", novel_links[0])
        dhtml = run_curl(novel_links[0])
        # Look for chapters
        clinks = re.findall(r'href="(https://www.divinedaolibrary.com/[a-z0-9-]+-chapter[^"]*)"', dhtml)
        print("Found chapter links:", len(clinks))
        if clinks:
            idx = dhtml.find(clinks[0])
            print("Structure around chapter:", dhtml[max(0, idx-100):idx+200])

print("\n--- Ranobes ---")
r_index = run_curl("https://ranobes.top/novels/")
rlinks = re.findall(r'href="(https://ranobes.top/novels/[^"]+)"', r_index)
if rlinks:
    print("Found Ranobes novel:", rlinks[0])
    rhtml = run_curl(rlinks[0])
    c_match = re.search(r'href="([^"]+)"[^>]*title="Go to table of contents"', rhtml)
    if c_match:
        curl2 = "https://ranobes.top" + c_match.group(1) if c_match.group(1).startswith('/') else c_match.group(1)
        print("Ranobes chapters URL:", curl2)
        rhtml2 = run_curl(curl2)
        if "window.__DATA__ =" in rhtml2:
            print("Found window.__DATA__")
            idx = rhtml2.find("window.__DATA__ =")
            print("Snippet:", rhtml2[max(0, idx-50):idx+200])
        else:
            print("NO window.__DATA__ in Ranobes chapters!")
            print(rhtml2[:500])
