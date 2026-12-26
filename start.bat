@echo off
cd /d "%~dp0"
python serve.py || (echo. & echo Python is needed to run the game: https://www.python.org/downloads/ & pause)
