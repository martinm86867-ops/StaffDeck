#!/usr/bin/env python3
"""
Inline Translation Script
Replaces Chinese text in source files with English using the i18n catalog.
This performs direct inline translation as requested.
"""

import re
from pathlib import Path
import json

# Load translation catalog
CATALOG_PATH = '/workspace/frontend-enterprise/src/i18n/en.json'

# Read catalog file and handle JSON parsing issues
with open(CATALOG_PATH, 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Build translation map manually to avoid JSON parsing issues
translations = {}
for line in lines[1:-1]:  # Skip opening and closing braces
    line = line.strip()
    if not line or line == ',':
        continue
    # Match pattern: "key": "value",
    match = re.match(r'"(.+?)":\s*"(.+?)"(,?)$', line)
    if match:
        key, value, _ = match.groups()
        # Unescape quotes in key
        key = key.replace('\\"', '"')
        translations[key] = value

print(f"Loaded {len(translations)} translations from catalog")

CHINESE_PATTERN = re.compile(r'[\u4e00-\u9fff]+')

def translate_string(s):
    """Translate a string using the catalog."""
    if s in translations:
        return translations[s]
    # Try to find partial matches for longer strings
    for zh, en in translations.items():
        if zh in s and len(zh) > 2:
            return s.replace(zh, en)
    return s

def process_file(file_path):
    """Process a single file for inline translation."""
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read()
        
        original_content = content
        
        # Find all Chinese text
        if not CHINESE_PATTERN.search(content):
            return False
        
        # Process string literals (both single and double quoted)
        def replace_string(match):
            quote = match.group(1)
            text = match.group(2)
            
            # Check if text contains Chinese
            if CHINESE_PATTERN.search(text):
                translated = translate_string(text)
                return f'{quote}{translated}{quote}'
            return match.group(0)
        
        # Replace double-quoted strings
        content = re.sub(r'"([^"\\]*(?:\\.[^"\\]*)*)"', replace_string, content)
        
        # Replace template literals (backticks) - more careful handling
        def replace_template(match):
            text = match.group(1)
            if CHINESE_PATTERN.search(text):
                translated = translate_string(text)
                return f'`{translated}`'
            return match.group(0)
        
        content = re.sub(r'`([^`\\]*(?:\\.[^`\\]*)*)`', replace_template, content)
        
        # Only write if changed
        if content != original_content:
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(content)
            return True
        
        return False
    
    except Exception as e:
        print(f"Error processing {file_path}: {e}")
        return False

def main():
    """Main translation function."""
    root_dir = Path('/workspace/frontend-enterprise/src')
    
    files_processed = 0
    files_modified = 0
    
    for ext in ['.tsx', '.ts', '.js', '.jsx']:
        for file_path in root_dir.rglob(f'*{ext}'):
            if 'node_modules' in str(file_path):
                continue
            
            files_processed += 1
            if process_file(file_path):
                files_modified += 1
                print(f"Modified: {file_path.relative_to(root_dir)}")
    
    print(f"\n=== Translation Complete ===")
    print(f"Files processed: {files_processed}")
    print(f"Files modified: {files_modified}")

if __name__ == '__main__':
    main()
