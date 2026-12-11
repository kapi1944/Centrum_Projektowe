' Dwuklik uruchamia Centrum Projektowe bez okna konsoli.
Set powloka = CreateObject("WScript.Shell")
katalog = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
argument = ""
If WScript.Arguments.Count > 0 Then argument = " " & WScript.Arguments(0)
powloka.Run "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & katalog & "\uruchom-centrum.ps1""" & argument, 0, False
