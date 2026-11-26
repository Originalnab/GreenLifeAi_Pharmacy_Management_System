from rest_framework.pagination import PageNumberPagination

class GreenLifeStandardPagination(PageNumberPagination):
    """
    Standard high-capacity pagination for GreenLife Pharmacy Management System.
    Permits clients to request custom page sizes up to 10,000 items (e.g. ?page_size=10000)
    or unpaginated querysets (e.g. ?pagination=none or ?page_size=all) for master data sync.
    """
    page_size = 100
    page_size_query_param = 'page_size'
    max_page_size = 10000

    def paginate_queryset(self, queryset, request, view=None):
        param = str(request.query_params.get('page_size', '')).lower()
        if request.query_params.get('pagination') == 'none' or param in ['all', 'none', '0']:
            return None
        return super().paginate_queryset(queryset, request, view=view)
