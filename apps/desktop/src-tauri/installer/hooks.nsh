; Turns the usual setup with its Next buttons into one small window: it installs by itself and opens the app.
; Tauri includes this file in its own template (bundle > windows > nsis > installerHooks in tauri.conf.json).
; "/P" and "/S" keep working as Tauri made them. The app updates itself with "/S /R /UPDATE" and shows nothing.
; The logos are packages/brand/artwork/wordmark-gradient.svg on black, 260 pixels wide at 100%.

Var Fresh ; 1 when somebody opened the setup themselves
Var CardDpi
Var CardWidth
Var CardHeight
Var CardLogo
Var CardLabel
Var CardText

!define MUI_CUSTOMFUNCTION_GUIINIT CardInit

; Tauri offers no hook for this page, so its macro is replaced by the same one with a function of ours.
!macroundef MUI_PAGE_INSTFILES
!macro MUI_PAGE_INSTFILES
  !verbose push
  !verbose ${MUI_VERBOSE}
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW CardShow
  !insertmacro MUI_PAGE_INIT
  !insertmacro MUI_PAGEDECLARATION_INSTFILES
  !verbose pop
!macroend

!macro CardPixels OUT SIZE
  IntOp ${OUT} ${SIZE} * $CardDpi
  IntOp ${OUT} ${OUT} / 96
!macroend

!macro CardAway ID
  GetDlgItem $0 $HWNDPARENT ${ID}
  System::Call 'user32::MoveWindow(p r0, i -3000, i 0, i 10, i 10, i 0)'
!macroend

; Tauri inserts this macro where its own variables are known. It has nothing to do with the finish page, which nobody sees.
!macro NSIS_HOOK_PREFINISHPAGE
  Function CardInit
    ${If} $PassiveMode <> 1
      StrCpy $Fresh 1
      StrCpy $PassiveMode 1
      ; Otherwise the page about an older installation removes that one first, in a window of its own.
      StrCpy $UpdateMode 1
    ${EndIf}

    System::Call 'user32::GetDC(p 0) p .r1'
    System::Call 'gdi32::GetDeviceCaps(p r1, i 88) i .r2'
    System::Call 'user32::ReleaseDC(p 0, p r1)'
    StrCpy $CardDpi $2
    !insertmacro CardPixels $CardWidth 420
    !insertmacro CardPixels $CardHeight 216

    ; No title bar, in the middle of the screen
    System::Call 'user32::GetWindowLong(p $HWNDPARENT, i -16) i .r0'
    IntOp $0 $0 & 0xFF30FFFF
    System::Call 'user32::SetWindowLong(p $HWNDPARENT, i -16, i r0)'
    System::Call 'user32::GetSystemMetrics(i 0) i .r1'
    System::Call 'user32::GetSystemMetrics(i 1) i .r2'
    IntOp $1 $1 - $CardWidth
    IntOp $1 $1 / 2
    IntOp $2 $2 - $CardHeight
    IntOp $2 $2 / 2
    System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r1, i r2, i $CardWidth, i $CardHeight, i 0x24)'
    SetCtlColors $HWNDPARENT "" 0x000000

    ; Moved and not hidden, because the setup shows its buttons again on every page.
    !insertmacro CardAway 1
    !insertmacro CardAway 2
    !insertmacro CardAway 3
    !insertmacro CardAway 1028
    !insertmacro CardAway 1034
    !insertmacro CardAway 1035
    !insertmacro CardAway 1036
    !insertmacro CardAway 1037
    !insertmacro CardAway 1038
    !insertmacro CardAway 1039
    !insertmacro CardAway 1045
    !insertmacro CardAway 1256
    ; The page takes the place of this one.
    GetDlgItem $0 $HWNDPARENT 1018
    System::Call 'user32::MoveWindow(p r0, i 0, i 0, i $CardWidth, i $CardHeight, i 0)'

    StrCpy $CardText "Installing HARDPVP"
    System::Call 'kernel32::GetUserDefaultUILanguage() i .r0'
    IntOp $0 $0 & 0x3FF
    ${If} $0 = 1
      StrCpy $CardText "جارٍ تثبيت HARDPVP"
    ${EndIf}
    System::Call 'user32::SetWindowText(p $HWNDPARENT, t "HARDPVP")'
  FunctionEnd

  Function CardShow
    ${If} $Fresh = 1
      StrCpy $UpdateMode 0
    ${EndIf}
    SetCtlColors $mui.InstFilesPage "" 0x000000
    ShowWindow $mui.InstFilesPage.Text ${SW_HIDE}
    ShowWindow $mui.InstFilesPage.ShowLogButton ${SW_HIDE}
    ShowWindow $mui.InstFilesPage.Log ${SW_HIDE}

    InitPluginsDir
    ${If} $CardDpi >= 192
      File "/oname=$PLUGINSDIR\logo.bmp" "${TAURIDIR}\installer\logo-200.bmp"
      StrCpy $3 520
    ${ElseIf} $CardDpi >= 144
      File "/oname=$PLUGINSDIR\logo.bmp" "${TAURIDIR}\installer\logo-150.bmp"
      StrCpy $3 390
    ${ElseIf} $CardDpi >= 120
      File "/oname=$PLUGINSDIR\logo.bmp" "${TAURIDIR}\installer\logo-125.bmp"
      StrCpy $3 325
    ${Else}
      File "/oname=$PLUGINSDIR\logo.bmp" "${TAURIDIR}\installer\logo-100.bmp"
      StrCpy $3 260
    ${EndIf}
    IntOp $1 $CardWidth - $3
    IntOp $1 $1 / 2
    !insertmacro CardPixels $2 26
    System::Call 'user32::CreateWindowEx(i 0, t "STATIC", t "", i 0x5000000E, i r1, i r2, i 10, i 10, p $mui.InstFilesPage, p 0, p 0, p 0) p .s'
    Pop $CardLogo
    System::Call 'user32::LoadImage(p 0, t "$PLUGINSDIR\logo.bmp", i 0, i 0, i 0, i 0x10) p .r0'
    SendMessage $CardLogo 0x172 0 $0

    ; A plain thin bar in our colors. Windows only takes colors for a bar without its own look.
    System::Call 'uxtheme::SetWindowTheme(p $mui.InstFilesPage.ProgressBar, w " ", w " ")'
    System::Call 'user32::SetWindowLong(p $mui.InstFilesPage.ProgressBar, i -20, i 0)'
    SendMessage $mui.InstFilesPage.ProgressBar 0x409 0 0xE6E05D
    SendMessage $mui.InstFilesPage.ProgressBar 0x2001 0 0x242424
    !insertmacro CardPixels $1 80
    !insertmacro CardPixels $2 148
    !insertmacro CardPixels $3 260
    !insertmacro CardPixels $4 4
    System::Call 'user32::SetWindowPos(p $mui.InstFilesPage.ProgressBar, p 0, i r1, i r2, i r3, i r4, i 0x24)'

    !insertmacro CardPixels $2 164
    !insertmacro CardPixels $4 24
    System::Call 'user32::CreateWindowEx(i 0, t "STATIC", t "$CardText", i 0x50000001, i 0, i r2, i $CardWidth, i r4, p $mui.InstFilesPage, p 0, p 0, p 0) p .s'
    Pop $CardLabel
    CreateFont $0 "Segoe UI" 10
    SendMessage $CardLabel ${WM_SETFONT} $0 1
    SetCtlColors $CardLabel 0xB8B8B8 0x000000
  FunctionEnd

  ; The window has no button to close it, so what went wrong is said here.
  Function .onInstFailed
    MessageBox MB_ICONEXCLAMATION "HARDPVP could not be installed. Check your internet connection, then open the setup again." /SD IDOK
    Quit
  FunctionEnd
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $Fresh = 1
    Sleep 800 ; Copying takes a moment only. Without this the window is gone before anybody knows what it was.
    Call RunMainBinary
  ${EndIf}
!macroend
