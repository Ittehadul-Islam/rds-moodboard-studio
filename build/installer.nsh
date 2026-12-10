; Installs the bundled OFL fonts for the current user (no admin rights) so exported
; PPTX/PSD files open with the right typefaces in PowerPoint/Photoshop. See DECISIONS D-30.
!macro customInstall
  CreateDirectory "$LOCALAPPDATA\Microsoft\Windows\Fonts"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\CormorantGaramond_400Regular.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\CormorantGaramond_400Regular.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "CormorantGaramond 400Regular (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\CormorantGaramond_400Regular.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\CormorantGaramond_400Regular_Italic.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\CormorantGaramond_400Regular_Italic.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "CormorantGaramond 400Regular Italic (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\CormorantGaramond_400Regular_Italic.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\CormorantGaramond_600SemiBold.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\CormorantGaramond_600SemiBold.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "CormorantGaramond 600SemiBold (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\CormorantGaramond_600SemiBold.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\CormorantGaramond_600SemiBold_Italic.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\CormorantGaramond_600SemiBold_Italic.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "CormorantGaramond 600SemiBold Italic (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\CormorantGaramond_600SemiBold_Italic.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\GreatVibes_400Regular.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\GreatVibes_400Regular.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "GreatVibes 400Regular (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\GreatVibes_400Regular.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\Montserrat_400Regular.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\Montserrat_400Regular.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "Montserrat 400Regular (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\Montserrat_400Regular.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\Montserrat_400Regular_Italic.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\Montserrat_400Regular_Italic.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "Montserrat 400Regular Italic (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\Montserrat_400Regular_Italic.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\Montserrat_600SemiBold.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\Montserrat_600SemiBold.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "Montserrat 600SemiBold (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\Montserrat_600SemiBold.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\Montserrat_600SemiBold_Italic.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\Montserrat_600SemiBold_Italic.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "Montserrat 600SemiBold Italic (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\Montserrat_600SemiBold_Italic.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\NotoSansBengali_400Regular.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\NotoSansBengali_400Regular.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "NotoSansBengali 400Regular (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\NotoSansBengali_400Regular.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\NotoSansBengali_600SemiBold.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\NotoSansBengali_600SemiBold.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "NotoSansBengali 600SemiBold (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\NotoSansBengali_600SemiBold.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\PlayfairDisplay_400Regular.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\PlayfairDisplay_400Regular.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "PlayfairDisplay 400Regular (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\PlayfairDisplay_400Regular.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\PlayfairDisplay_400Regular_Italic.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\PlayfairDisplay_400Regular_Italic.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "PlayfairDisplay 400Regular Italic (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\PlayfairDisplay_400Regular_Italic.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\PlayfairDisplay_600SemiBold.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\PlayfairDisplay_600SemiBold.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "PlayfairDisplay 600SemiBold (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\PlayfairDisplay_600SemiBold.ttf"
  CopyFiles /SILENT "$INSTDIR\resources\fonts\PlayfairDisplay_600SemiBold_Italic.ttf" "$LOCALAPPDATA\Microsoft\Windows\Fonts\PlayfairDisplay_600SemiBold_Italic.ttf"
  WriteRegStr HKCU "Software\Microsoft\Windows NT\CurrentVersion\Fonts" "PlayfairDisplay 600SemiBold Italic (TrueType)" "$LOCALAPPDATA\Microsoft\Windows\Fonts\PlayfairDisplay_600SemiBold_Italic.ttf"
  SendMessage 0xFFFF 0x001D 0 0 /TIMEOUT=2000 ; HWND_BROADCAST, WM_FONTCHANGE
!macroend

; Fonts stay installed on uninstall: documents made with them keep rendering.
!macro customUnInstall
!macroend
