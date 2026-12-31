@echo off
setlocal
cd /d "%~dp0"
for %%T in (node.exe npm.cmd cmake.exe ctest.exe) do where %%T >nul 2>nul || (echo Missing %%T & exit /b 2)
node -e "if(parseInt(process.versions.node)<22 || process.arch!=='x64' || process.platform!=='win32')process.exit(1)" || (echo Install x64 Node 24 for Windows. & exit /b 2)
call npm ci || exit /b 3
cmake -S . -B build -A x64 -DBUILD_TESTING=ON || (echo Requires Visual Studio 2022 or newer with Desktop C++ and Windows SDK. & exit /b 4)
cmake --build build --config Release --parallel || exit /b 5
ctest --test-dir build -C Release --output-on-failure || exit /b 6
call npm test || exit /b 7
call npm run build || exit /b 8
call npm run ui || exit /b 9
node tests/windows.cjs || exit /b 10
call npm run package || exit /b 11
node scripts/release.mjs || exit /b 12
echo Release files are in "%CD%\outputs"
exit /b 0
