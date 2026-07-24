#!/usr/bin/env python3
"""
Translate Chinese markdown files to English
"""

import os
import re
import json
from pathlib import Path

# Load existing translation catalog
EN_JSON_PATH = "/workspace/frontend-enterprise/src/i18n/en.json"
with open(EN_JSON_PATH, 'r', encoding='utf-8') as f:
    translation_catalog = json.load(f)

# Build reverse lookup (Chinese -> English)
zh_to_en = {}
for zh, en in translation_catalog.items():
    zh_to_en[zh] = en

def translate_line(line):
    """Translate a line containing Chinese text."""
    result = line
    
    # Try to find and translate Chinese phrases
    # This is a simplified approach - looks for quoted strings and common patterns
    for zh, en in sorted(zh_to_en.items(), key=lambda x: -len(x[0])):
        if zh in result:
            result = result.replace(zh, en)
    
    return result

def process_file(filepath):
    """Process a markdown file and return translated content."""
    with open(filepath, 'r', encoding='utf-8') as f:
        lines = f.readlines()
    
    original_lines = lines[:]
    modified = False
    
    for i, line in enumerate(lines):
        # Skip code blocks
        if line.strip().startswith('```'):
            continue
        
        # Check if line contains Chinese
        if re.search(r'[\u4e00-\u9fff]', line):
            translated = translate_line(line)
            if translated != line:
                lines[i] = translated
                modified = True
    
    if modified:
        return ''.join(lines)
    return None

def main():
    # Find all MD files
    md_files = list(Path("/workspace").rglob("*.md"))
    
    processed_count = 0
    for filepath in md_files:
        # Skip node_modules and similar
        if 'node_modules' in str(filepath) or '.git' in str(filepath):
            continue
            
        result = process_file(filepath)
        if result:
            with open(filepath, 'w', encoding='utf-8') as f:
                f.write(result)
            processed_count += 1
            print(f"Translated: {filepath}")
    
    print(f"\nTotal files processed: {processed_count}")

if __name__ == "__main__":
    main()
