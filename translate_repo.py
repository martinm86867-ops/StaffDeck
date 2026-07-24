#!/usr/bin/env python3
"""
Repository Translation Script
Translates Chinese text to English in source code files using the existing i18n catalog.
Preserves code structure, variables, and AST integrity.
"""

import os
import re
import json
from pathlib import Path
from typing import Dict, Set, Tuple

# Load translation catalog
CATALOG_PATH = '/workspace/frontend-enterprise/src/i18n/en.json'
with open(CATALOG_PATH, 'r', encoding='utf-8') as f:
    TRANSLATION_CATALOG = json.load(f)

# Build reverse lookup (Chinese -> English)
ZH_TO_EN = {zh: en for zh, en in TRANSLATION_CATALOG.items()}

# Patterns to identify Chinese text
CHINESE_PATTERN = re.compile(r'[\u4e00-\u9fff]+')

# File extensions to process
SOURCE_EXTENSIONS = {'.ts', '.tsx', '.js', '.jsx', '.py', '.md', '.txt', '.json'}

def find_chinese_strings(content: str) -> Set[str]:
    """Find all unique Chinese strings in content."""
    return set(CHINESE_PATTERN.findall(content))

def translate_string(s: str) -> str:
    """Translate a Chinese string to English using the catalog."""
    # Try exact match first
    if s in ZH_TO_EN:
        return ZH_TO_EN[s]
    
    # Try to find partial matches or similar patterns
    for zh, en in ZH_TO_EN.items():
        if s.strip() == zh.strip():
            return en
    
    # If no translation found, return original
    return s

def translate_in_context(content: str, file_path: str) -> str:
    """
    Translate Chinese text in context while preserving code structure.
    Handles JSX, strings, comments, and other contexts.
    """
    lines = content.split('\n')
    result_lines = []
    
    for line in lines:
        translated_line = line
        
        # Find all Chinese character sequences
        chinese_matches = list(CHINESE_PATTERN.finditer(line))
        
        if not chinese_matches:
            result_lines.append(translated_line)
            continue
        
        # Process from end to start to preserve positions
        for match in reversed(chinese_matches):
            start, end = match.span()
            chinese_text = match.group()
            
            # Check if this is inside a string literal
            before = line[:start]
            after = line[end:]
            
            # Count quotes to determine if we're in a string
            single_quotes_before = before.count("'") - before.count("\\'")
            double_quotes_before = before.count('"') - before.count('\\"')
            
            in_single_string = single_quotes_before % 2 == 1
            in_double_string = double_quotes_before % 2 == 1
            
            # Check if in JSX text content (between > and <)
            last_gt = before.rfind('>')
            last_lt = before.rfind('<')
            in_jsx_text = last_gt > last_lt if (last_gt != -1 or last_lt != -1) else False
            
            # Check if in comment
            in_comment = '//' in before or ('/*' in before and '*/' not in before)
            
            # Only translate if in appropriate context
            if in_single_string or in_double_string or in_jsx_text or in_comment:
                # Look up in catalog
                # Try to find the longest matching phrase
                best_match = None
                best_len = 0
                
                # Search for phrases containing this Chinese text
                for zh_phrase in ZH_TO_EN.keys():
                    if chinese_text in zh_phrase:
                        # Check if the full phrase exists in the line
                        if zh_phrase in line:
                            if len(zh_phrase) > best_len:
                                best_match = zh_phrase
                                best_len = len(zh_phrase)
                
                if best_match:
                    # Replace the full phrase
                    translated_line = translated_line.replace(
                        best_match, 
                        ZH_TO_EN[best_match],
                        1
                    )
                else:
                    # Try exact match for the extracted text
                    # Find the complete string containing this Chinese text
                    if in_double_string:
                        # Find string boundaries
                        string_start = before.rfind('"') + 1
                        string_end = len(before) + (after.find('"') if '"' in after else len(after))
                        full_string = line[string_start:string_end]
                        
                        # Try to translate the full string
                        if full_string in ZH_TO_EN:
                            translated_line = (
                                line[:string_start] + 
                                ZH_TO_EN[full_string] + 
                                line[string_end:]
                            )
        
        result_lines.append(translated_line)
    
    return '\n'.join(result_lines)

def process_file(file_path: Path) -> bool:
    """Process a single file for translation."""
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read()
        
        # Check if file contains Chinese
        if not CHINESE_PATTERN.search(content):
            return False
        
        # Translate
        translated_content = translate_in_context(content, str(file_path))
        
        # Only write if changed
        if translated_content != content:
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(translated_content)
            return True
        
        return False
    except Exception as e:
        print(f"Error processing {file_path}: {e}")
        return False

def main():
    """Main translation function."""
    root_dir = Path('/workspace')
    
    # Find all source files
    files_processed = 0
    files_modified = 0
    
    for ext in SOURCE_EXTENSIONS:
        for file_path in root_dir.rglob(f'*{ext}'):
            # Skip node_modules, build directories, etc.
            if any(part in str(file_path) for part in ['node_modules', 'dist', 'build', '.git']):
                continue
            
            files_processed += 1
            if process_file(file_path):
                files_modified += 1
                print(f"Modified: {file_path}")
    
    print(f"\nTranslation complete!")
    print(f"Files processed: {files_processed}")
    print(f"Files modified: {files_modified}")

if __name__ == '__main__':
    main()
