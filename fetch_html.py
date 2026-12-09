import urllib.request
import re

def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'})
    try:
        with urllib.request.urlopen(req) as response:
            return response.read().decode('utf-8', errors='ignore')
    except Exception as e:
        return str(e)

d_index = fetch("https://www.divinedaolibrary.com/novels")
# Find the list of novels
links = re.findall(r'href="(https://www.divinedaolibrary.com/[^"/]+-novel/)"', d_index)
if links:
    print("Found links:", links[:3])
    # Fetch first novel
    dhtml = fetch(links[0])
    idx = dhtml.find('Chapter 1')
    if idx != -1:
        print("Chapters around:", dhtml[max(0, idx-100):idx+200])
    else:
        # try to find chapter links
        clinks = re.findall(r'href="(https://www.divinedaolibrary.com/[a-z0-9-]+-chapter[^"]*)"', dhtml)
        print("Chapter links:", clinks[:3])
else:
    print("No novel links found")
