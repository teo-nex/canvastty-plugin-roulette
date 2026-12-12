"""Exercise the actual CLI in a local PTY without touching user sessions."""
import fcntl, os, pty, select, struct, termios, time, subprocess, re
from pathlib import Path
fd,child=pty.openpty()
fcntl.ioctl(child,termios.TIOCSWINSZ,struct.pack("HHHH",24,80,0,0))
game=subprocess.Popen(["node","terminal.cjs"],cwd=Path(__file__).resolve().parents[1],stdin=child,stdout=child,stderr=child)
os.close(child)
def read_until(text,timeout=6):
    data=b""
    end=time.monotonic()+timeout
    while text.encode() not in data:
        if not select.select([fd],[],[],max(0,end-time.monotonic()))[0]: break
        try:data=(data+os.read(fd,65536))[-90000:]
        except OSError:break
    assert text.encode() in data, (text,data[-300:])
    return data
try:
    initial=read_until("ИСПЫТАЙ УДАЧУ!")
    assert "Дубль".encode() in initial and "Бомба".encode() in initial
    if os.uname().sysname=='Darwin' and subprocess.check_output(['node','-p','typeof WebSocket']).strip()==b'function':
        os.write(fd,b"d")
        read_until("Client ID")
        os.write(fd,b"123")
        read_until("123")
        os.write(fd,b"\r")
        read_until("ID цели")
        os.write(fd,b"\x1b")
        read_until("ИСПЫТАЙ УДАЧУ!")
        print("DonationAlerts form OK (Client ID, goal ID, cancel before login)")
    os.write(fd,b" ")
    read_until("КРУТИМ")
    read_until("ХАОСА  /  02")
    os.write(fd,b"r")
    read_until("ИСПЫТАЙ УДАЧУ!")
    os.write(fd,b"q")
    read_until("\x1b[?1049l")
    assert game.wait(timeout=2)==0
    print("PTY OK (80×24): launch, spin, round 2, reset, quit, alternate screen restored")
finally:
    if game.poll() is None: game.terminate()
    os.close(fd)
