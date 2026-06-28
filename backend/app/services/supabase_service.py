import os
import re
import supabase._sync.client
from supabase import create_client, Client

# Workaround for Python 3.8 and Supabase key format validation:
# Since older versions of the Supabase SDK expect a JWT format key and fail on the newer
# "sb_secret_" and "sb_publishable_" formats, we temporarily monkeypatch the regex validation.
_original_match = re.match
def _custom_match(pattern, string, flags=0):
    if pattern == r"^[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*$":
        return True
    return _original_match(pattern, string, flags)

supabase._sync.client.re.match = _custom_match

_supabase_client = None

def get_supabase_client() -> Client:
    """
    Returns a singleton instance of the Supabase Client.
    Requires SUPABASE_URL and SUPABASE_KEY (service role key) in env.
    """
    global _supabase_client
    if _supabase_client is None:
        url = os.environ.get("SUPABASE_URL")
        key = os.environ.get("SUPABASE_KEY")
        if not url or not key:
            raise ValueError("SUPABASE_URL and SUPABASE_KEY environment variables must be set")
        _supabase_client = create_client(url, key)
    return _supabase_client
