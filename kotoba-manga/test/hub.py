import http.server, functools, sys
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin','*'); self.send_header('Cross-Origin-Resource-Policy','cross-origin'); super().end_headers()
    def log_message(self,*a): open('/root/kmgtest/hub.log','a').write(self.path+'\n')
http.server.ThreadingHTTPServer(('127.0.0.1',8899),functools.partial(H,directory='/root/kmgtest/hub')).serve_forever()
