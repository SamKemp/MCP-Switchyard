vcl 4.1;

backend manager_origin {
  .host = "origin.example.internal";
  .port = "3000";
}

backend mcp_origin {
  .host = "origin.example.internal";
  .port = "4100";
}

sub vcl_recv {
  if (req.http.host == "mcp.example.com") {
    set req.backend_hint = mcp_origin;
    return (hash);
  }

  set req.backend_hint = manager_origin;
}

sub vcl_deliver {
  set resp.http.X-Switchyard-Route = if(req.http.host == "mcp.example.com", "mcp", "manager");
}