"use client";


import {
useQuery
}
from "@tanstack/react-query";


import {categoryService} from "@/services/category.service";



export function useCategories(){


return useQuery({

queryKey:[
"categories"
],

queryFn:
    categoryService.getAllCategory,

staleTime: 60 * 60 * 1000,
gcTime: 60 * 60 * 1000,

});


}