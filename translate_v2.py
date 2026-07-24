#!/usr/bin/env python3
"""
Repository Translation Script v2
Optimized version that processes files more efficiently.
"""

import os
import re
import json
from pathlib import Path

# Load translation catalog
CATALOG_PATH = '/workspace/frontend-enterprise/src/i18n/en.json'
with open(CATALOG_PATH, 'r', encoding='utf-8') as f:
    TRANSLATION_CATALOG = json.load(f)

# Build reverse lookup (Chinese -> English)
ZH_TO_EN = {zh: en for zh, en in TRANSLATION_CATALOG.items()}

# Patterns to identify Chinese text
CHINESE_PATTERN = re.compile(r'[\u4e00-\u9fff]+')

def translate_line(line: str) -> str:
    """Translate Chinese text in a single line using full-string matching."""
    
    # Find all quoted strings in the line
    string_pattern = re.compile(r'(["\'])(.*?)\1')
    
    def replace_string(match):
        quote = match.group(1)
        content = match.group(2)
        
        # Check if content contains Chinese
        if CHINESE_PATTERN.search(content):
            # Try exact match first
            if content in ZH_TO_EN:
                return f"{quote}{ZH_TO_EN[content]}{quote}"
            
            # Try to find longest matching phrase
            best_match = None
            best_len = 0
            for zh_phrase in ZH_TO_EN.keys():
                if zh_phrase == content and len(zh_phrase) > best_len:
                    best_match = zh_phrase
                    best_len = len(zh_phrase)
            
            if best_match:
                return f"{quote}{ZH_TO_EN[best_match]}{quote}"
        
        return match.group(0)
    
    # Replace strings
    result = string_pattern.sub(replace_string, line)
    
    # Handle JSX text content (text between > and < or at end of line after >)
    # This is more complex, so we'll handle it with a simpler approach:
    # Look for patterns like }>Chinese Text< or >Chinese Text<
    jsx_pattern = re.compile(r'>([^<]*?[\u4e00-\u9fff][^<]*?)<')
    
    def replace_jsx(match):
        content = match.group(1)
        if content.strip() in ZH_TO_EN:
            return f">{ZH_TO_EN[content.strip()]}<"
        return match.group(0)
    
    result = jsx_pattern.sub(replace_jsx, result)
    
    return result

def process_file(file_path: Path) -> bool:
    """Process a single file for translation."""
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            lines = f.readlines()
        
        # Check if file contains Chinese
        content = ''.join(lines)
        if not CHINESE_PATTERN.search(content):
            return False
        
        # Translate line by line
        translated_lines = []
        changed = False
        
        for line in lines:
            translated_line = translate_line(line)
            translated_lines.append(translated_line)
            if translated_line != line:
                changed = True
        
        # Only write if changed
        if changed:
            with open(file_path, 'w', encoding='utf-8') as f:
                f.writelines(translated_lines)
            return True
        
        return False
    except Exception as e:
        print(f"Error processing {file_path}: {e}")
        return False

def main():
    """Main translation function."""
    root_dir = Path('/workspace/frontend-enterprise/src')
    
    # Find all source files
    files_processed = 0
    files_modified = 0
    
    for ext in ['.tsx', '.ts', '.js', '.jsx']:
        for file_path in root_dir.rglob(f'*{ext}'):
            # Skip node_modules
            if 'node_modules' in str(file_path):
                continue
            
            files_processed += 1
            if process_file(file_path):
                files_modified += 1
                print(f"Modified: {file_path.relative_to(root_dir)}")
    
    print(f"\nTranslation complete!")
    print(f"Files processed: {files_processed}")
    print(f"Files modified: {files_modified}")

if __name__ == '__main__':
    main()
