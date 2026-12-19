from appium.webdriver.common.appiumby import AppiumBy
from selenium.webdriver.common.by import By

# (By.XPATH, "//a.Row[@text='in a comment']")
TITLE = (By.XPATH, '//a.Text[@text="Title"]')
PAIR = ('xpath', '//a.Text[@text="Title"]')
RAW = (AppiumBy.XPATH, r"//a.Text[@text='raw']")
TRIPLE = (AppiumBy.XPATH, """//a.Text[@text="triple"]""")
LOCATORS = {
    'save_toast': (By.XPATH, '//*[@text="Saved"]'),
    'title': (By.XPATH, '//*[@text="Title"]'),
}
CONSTANT = "//a.Row[@text='{}']"


class Page:
    def calls(self, name, i):
        self.driver.find_element(AppiumBy.XPATH, '//a.List/a.Row').click()
        self.driver.find_elements(AppiumBy.XPATH, '//a.List/a.Row')
        self.driver.find_element(by=AppiumBy.XPATH, value='//a.List/a.Row')
        self.driver.find_element('xpath', "//a.Row[@text='x']")
        self.lookup("xpath", "//a.Row[@text='x']")
        WebDriverWait(self.driver, 5).until(EC.presence_of_element_located((By.XPATH, '//a.List/a.Row')))
        row = self.driver.find_element(By.ID, 'row')
        row.find_element(By.XPATH, './/a.Cell')
        self.driver.find_element(By.XPATH, f'//a.Row[@text="{name}"]/a.Cell[@text="{{x}}"]')
        self.driver.find_element(By.XPATH, '//a.Row[@text="%s"]' % name)
        self.driver.find_element(By.XPATH, '//a.Row[@text="{}"]/a.Cell[@text="{}"]'.format(name, i))
        self.driver.find_element(By.XPATH, '//a.Row[@text="{0}"]/a.Cell[@text="{1}"]'.format(name, i))
        self.driver.find_element(By.XPATH, '//a.Row[@text="%s"]' % name + '/a.Cell')
        self.driver.find_element(By.XPATH, '//a.Row' if i else '//a.Cell')
        self.driver.find_element(
            By.XPATH,
            '//a.Row[@text="a"'
            ' and @enabled="true"]')
        self.driver.find_element(By.XPATH, '//a.Row[@text="' + name + '"]')
        self.driver.find_element(By.XPATH, '//a.Row[@text="100%" and @content-desc="' + 'a%s"]' % name)
        self.driver.find_element_by_xpath('//a.Row')

    def wait_for_toast(self):
        return self.driver.find_element(By.XPATH, '//*[contains(@text, "Saved")]')
