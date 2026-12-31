' Dwuklik zatrzymuje serwery Centrum Projektowego bez okna konsoli. Dane pozostaja.
Set powloka = CreateObject("WScript.Shell")
katalog = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
argumenty = ""
For Each argument In WScript.Arguments
  argumenty = argumenty & " " & argument
Next
powloka.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & katalog & "\zatrzymaj-centrum.ps1""" & argumenty, 0, False
